import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Injectable } from '@nestjs/common';
import {
  ClientStatus,
  NotificationType,
} from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type {
  AuditContext,
  RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import type { RecordScope } from '../access/record-scope.js';
import { AuditService } from '../audit/audit.service.js';
import { LeadSourcesService } from '../lead-sources/lead-sources.service.js';
import { nextStatuses } from './client-status.machine.js';
import type {
  ChangeClientStatusDto,
  CreateClientDto,
  UpdateClientDto,
} from './dto/client-input.dto.js';
import type { ClientPreferencesDto } from './dto/client-preferences.dto.js';
import type { ListClientsQueryDto } from './dto/list-clients-query.dto.js';
import type {
  ClientDetailDto,
  ClientListResponseDto,
} from './dto/client-responses.dto.js';
import { ClientsQueryRepository } from './clients-query.repository.js';
import { clientErrors } from './clients.errors.js';
import { toAuditSnapshot, toDetail, toListItem } from './clients.mapper.js';
import { clientsPolicy } from './clients.policy.js';
import { ClientsRepository } from './clients.repository.js';
import type {
  ClientFields,
  ClientRecord,
  ContactKeys,
  PreferenceValues,
} from './clients.types.js';

const ENTITY = 'Client';

/** The preference set as stored, from the form (§5). */
function toPreferenceValues(input: ClientPreferencesDto): PreferenceValues {
  return {
    listingType: input.listingType ?? null,
    minBudget: input.minBudget ?? null,
    maxBudget: input.maxBudget ?? null,
    currency: input.currency ?? 'SGD',
    propertyTypes: [...new Set(input.propertyTypes ?? [])],
    areas: input.areas ?? [],
    minBedrooms: input.minBedrooms ?? null,
    maxBedrooms: input.maxBedrooms ?? null,
    minBathrooms: input.minBathrooms ?? null,
    minSizeSqm: input.minSizeSqm ?? null,
    maxSizeSqm: input.maxSizeSqm ?? null,
    mustHaves: input.mustHaves ?? [],
    moveInDate: input.moveInDate ?? null,
  };
}

type OwnClientWork = (client: ClientRecord, tx: DbClient) => Promise<void>;

/** Clients (docs/business/clients.md). Agents write their own; admins read. */
@Injectable()
export class ClientsService {
  constructor(
    private readonly clients: ClientsRepository,
    private readonly queries: ClientsQueryRepository,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly leadSources: LeadSourcesService,
    private readonly transactions: TransactionRunner,
    private readonly notifications: NotificationsService,
    private readonly prisma: PrismaService,
  ) {}

  async list(
    user: AuthUser,
    query: ListClientsQueryDto,
  ): Promise<ClientListResponseDto> {
    const scope = await this.access.scopeFor(user);
    const { rows, total } = await this.queries.list({ ...query, scope });
    return {
      items: rows.map(toListItem),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async get(user: AuthUser, id: string): Promise<ClientDetailDto> {
    const scope = await this.access.scopeFor(user);
    const client = await this.clients.findInScope(id, scope);
    if (!client) throw clientErrors.notFound();
    return this.detailFor(scope, client);
  }

  /** §2: a lead of the agent who creates it. */
  async create(
    user: AuthUser,
    input: CreateClientDto,
    context: RequestContext,
  ): Promise<ClientDetailDto> {
    const agentId = await this.writerAgentId(user);
    const fields: ClientFields = {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email ?? null,
      phone: input.phone ?? null,
      intent: input.intent,
      leadSourceId: input.leadSourceId,
      notes: input.notes ?? null,
    };
    await this.assertWritable(fields, null, fields.leadSourceId);
    const client = await this.transactions.run(async (tx) => {
      const id = await this.clients.create(
        { ...fields, assignedAgentId: agentId },
        tx,
      );
      const created = await this.clients.findById(id, tx);
      await this.record(context, 'client.created', id, { after: created }, tx);
      return created;
    });
    return this.ownDetail(client);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateClientDto,
    context: RequestContext,
  ): Promise<ClientDetailDto> {
    return this.writeOwn(
      user,
      id,
      context,
      'client.updated',
      async (before, tx) => {
        const changes: Partial<ClientFields> = { ...input };
        // lead-sources.md §3: an edited client keeps or gets a source.
        // A PATCH may send null to clear it, which is refused.
        const requested = input.leadSourceId as string | null | undefined;
        if (requested === null) {
          throw clientErrors.leadSourceRequired();
        }
        await this.assertWritable(
          {
            email: changes.email === undefined ? before.email : changes.email,
            phone: changes.phone === undefined ? before.phone : changes.phone,
          },
          id,
          changes.leadSourceId !== undefined &&
            changes.leadSourceId !== before.leadSource.id
            ? changes.leadSourceId
            : null,
        );
        await this.clients.update(id, changes, tx);
      },
    );
  }

  /** §4: the state machine; reopening clears the reason (decision). */
  async changeStatus(
    user: AuthUser,
    id: string,
    input: ChangeClientStatusDto,
    context: RequestContext,
  ): Promise<ClientDetailDto> {
    const reason = input.lostReason ?? null;
    return this.writeOwn(
      user,
      id,
      context,
      'client.status_changed',
      async (before, tx) => {
        clientsPolicy.assertTransition(before.status, input.status, reason);
        const lostReason = input.status === ClientStatus.LOST ? reason : null;
        await this.clients.setStatus(id, input.status, lostReason, tx);
      },
    );
  }

  /** §5: the whole preference set, replaced at once. */
  async savePreferences(
    user: AuthUser,
    id: string,
    input: ClientPreferencesDto,
    context: RequestContext,
  ): Promise<ClientDetailDto> {
    const values = toPreferenceValues(input);
    clientsPolicy.assertPreferenceRanges(values);
    return this.writeOwn(
      user,
      id,
      context,
      'client.preferences_saved',
      (_before, tx) => this.clients.savePreferences(id, values, tx),
    );
  }

  /** The client's own preferences (client-portal.md §2). */
  async preferencesOf(clientId: string): Promise<PreferenceValues | null> {
    const client = await this.clients.findById(clientId, this.prisma);
    return client.preferences;
  }

  /**
   * client-portal.md §2: the client edits their own preferences, with the
   * agent's checks; the agent hears of it (§4).
   */
  async savePreferencesForClient(
    clientId: string,
    input: ClientPreferencesDto,
    context: RequestContext,
  ): Promise<PreferenceValues | null> {
    const values = toPreferenceValues(input);
    clientsPolicy.assertPreferenceRanges(values);
    return this.transactions.run(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM clients
        WHERE id = ${clientId}::uuid AND "deletedAt" IS NULL FOR UPDATE`;
      if (!locked) throw clientErrors.notFound();
      const before = await this.clients.findById(clientId, tx);
      await this.clients.savePreferences(clientId, values, tx);
      const after = await this.clients.findById(clientId, tx);
      await this.record(
        context,
        'client.preferences_saved',
        clientId,
        { before, after },
        tx,
      );
      const [agent] = await tx.$queryRaw<{ userId: string }[]>`
        SELECT a."userId" FROM clients c
        JOIN agent_profiles a ON a.id = c."assignedAgentId"
        WHERE c.id = ${clientId}::uuid`;
      if (agent) {
        await this.notifications.notify(tx, {
          userId: agent.userId,
          actorId: context.actorId,
          type: NotificationType.SYSTEM,
          title: `${after.firstName} ${after.lastName} updated their preferences`,
          link: `/clients/${clientId}`,
        });
      }
      return after.preferences;
    });
  }

  /** §6: soft delete, only without viewings or deals. */
  async delete(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<void> {
    const agentId = await this.writerAgentId(user);
    await this.transactions.run(async (tx) => {
      const before = await this.lockOwn(id, agentId, tx);
      clientsPolicy.assertCanDelete(await this.clients.countHistory(id, tx));
      await this.clients.softDelete(id, new Date(), tx);
      await this.record(context, 'client.deleted', id, { before }, tx);
    });
  }

  /**
   * For viewings (clients.md §4): locks the agent's own client in `tx` and
   * makes a LEAD active, audited as an automatic status change. Throws
   * CLIENT_NOT_FOUND when the client is not the agent's.
   */
  async holdForViewing(
    clientId: string,
    agentProfileId: string,
    context: RequestContext,
    tx: DbClient,
  ): Promise<ClientRecord> {
    const before = await this.lockOwn(clientId, agentProfileId, tx);
    if (before.status !== ClientStatus.LEAD) return before;
    await this.clients.setStatus(clientId, ClientStatus.ACTIVE, null, tx);
    const after = await this.clients.findById(clientId, tx);
    await this.record(
      context,
      'client.activated_by_viewing',
      clientId,
      { before, after },
      tx,
    );
    return after;
  }

  /**
   * For deals (deals.md §2): the agent's own client, locked in `tx`. The
   * caller checks the status. Throws CLIENT_NOT_FOUND when not the agent's.
   */
  holdForDeal(
    clientId: string,
    agentProfileId: string,
    tx: DbClient,
  ): Promise<ClientRecord> {
    return this.lockOwn(clientId, agentProfileId, tx);
  }

  /**
   * For deals (deals.md §4 and decisions): when a deal is won and the client
   * has no other open deal, the client becomes CLOSED. A system move, so a
   * LEAD who never viewed closes too. The caller holds the deal locks.
   */
  async closeAfterWin(
    clientId: string,
    agentProfileId: string,
    hasOtherOpenDeals: boolean,
    context: AuditContext,
    tx: DbClient,
  ): Promise<void> {
    const before = await this.lockOwn(clientId, agentProfileId, tx);
    const closable =
      before.status === ClientStatus.LEAD ||
      before.status === ClientStatus.ACTIVE;
    if (!closable || hasOtherOpenDeals) return;
    await this.clients.setStatus(clientId, ClientStatus.CLOSED, null, tx);
    const after = await this.clients.findById(clientId, tx);
    await this.record(
      context,
      'client.closed_by_deal',
      clientId,
      { before, after },
      tx,
    );
  }

  private async writeOwn(
    user: AuthUser,
    id: string,
    context: RequestContext,
    action: string,
    work: OwnClientWork,
  ): Promise<ClientDetailDto> {
    const agentId = await this.writerAgentId(user);
    const client = await this.transactions.run(async (tx) => {
      const before = await this.lockOwn(id, agentId, tx);
      await work(before, tx);
      const after = await this.clients.findById(id, tx);
      await this.record(context, action, id, { before, after }, tx);
      return after;
    });
    return this.ownDetail(client);
  }

  /** The agent's own live client, locked; anyone else's is not found. */
  private async lockOwn(
    id: string,
    agentId: string,
    tx: DbClient,
  ): Promise<ClientRecord> {
    if (!(await this.clients.lockOwn(id, agentId, tx))) {
      throw clientErrors.notFound();
    }
    return this.clients.findById(id, tx);
  }

  private async writerAgentId(user: AuthUser): Promise<string> {
    return clientsPolicy.writerAgentId(await this.access.scopeFor(user));
  }

  /** §2, §3 and the lead source rule. Unique indexes catch races. */
  private async assertWritable(
    contact: ContactKeys,
    clientId: string | null,
    newLeadSourceId: string | null,
  ): Promise<void> {
    clientsPolicy.assertHasContact(contact);
    if (
      newLeadSourceId &&
      !(await this.leadSources.isSelectable(newLeadSourceId))
    ) {
      throw clientErrors.leadSourceInvalid();
    }
    if (await this.clients.hasDuplicate(contact, clientId)) {
      throw clientErrors.duplicate();
    }
  }

  private detailFor(scope: RecordScope, client: ClientRecord): ClientDetailDto {
    const isOwn =
      scope.kind === 'agent' && client.agentProfileId === scope.agentProfileId;
    return toDetail(client, isOwn ? nextStatuses(client.status) : []);
  }

  private ownDetail(client: ClientRecord): ClientDetailDto {
    return toDetail(client, nextStatuses(client.status));
  }

  private record(
    context: AuditContext,
    action: string,
    entityId: string,
    change: { before?: ClientRecord; after?: ClientRecord },
    tx: DbClient,
  ): Promise<void> {
    return this.audit.record(
      context,
      {
        action,
        entityType: ENTITY,
        entityId,
        before: change.before ? toAuditSnapshot(change.before) : null,
        after: change.after ? toAuditSnapshot(change.after) : null,
      },
      tx,
    );
  }
}
