import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreateOwnerDto, UpdateOwnerDto } from './dto/owner-input.dto.js';
import type { ListOwnersQueryDto } from './dto/list-owners-query.dto.js';
import type {
  OwnerDetailDto,
  OwnerListResponseDto,
} from './dto/owner-responses.dto.js';
import { OwnersQueryRepository } from './owners-query.repository.js';
import { ownerErrors } from './owners.errors.js';
import { toAuditSnapshot, toDetail, toListItem } from './owners.mapper.js';
import { ownersPolicy } from './owners.policy.js';
import { OwnersRepository } from './owners.repository.js';
import type { ContactKeys, OwnerFields, OwnerRecord } from './owners.types.js';

const ENTITY = 'Owner';

/** Owners (docs/business/owners.md). Agents write their own; admins read. */
@Injectable()
export class OwnersService {
  constructor(
    private readonly owners: OwnersRepository,
    private readonly queries: OwnersQueryRepository,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async list(
    user: AuthUser,
    query: ListOwnersQueryDto,
  ): Promise<OwnerListResponseDto> {
    const scope = await this.access.scopeFor(user);
    const { rows, total } = await this.queries.list({ ...query, scope });
    return {
      items: rows.map(toListItem),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async get(user: AuthUser, id: string): Promise<OwnerDetailDto> {
    const owner = await this.find(user, id);
    return toDetail(owner, await this.owners.findLiveProperties(id));
  }

  /** §2: assigned to the agent who creates it. */
  async create(
    user: AuthUser,
    input: CreateOwnerDto,
    context: RequestContext,
  ): Promise<OwnerDetailDto> {
    const agentId = await this.writerAgentId(user);
    const fields: OwnerFields = {
      type: input.type,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email ?? null,
      phone: input.phone ?? null,
      notes: input.notes ?? null,
    };
    await this.assertWritableContact(
      { email: fields.email, phone: fields.phone },
      null,
    );
    const owner = await this.transactions.run(async (tx) => {
      const created = await this.owners.create(
        { ...fields, assignedAgentId: agentId },
        tx,
      );
      await this.record(
        context,
        'owner.created',
        created.id,
        { after: created },
        tx,
      );
      return created;
    });
    return toDetail(owner, []);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateOwnerDto,
    context: RequestContext,
  ): Promise<OwnerDetailDto> {
    const before = await this.findOwn(await this.writerAgentId(user), id);
    const changes: Partial<OwnerFields> = { ...input };
    await this.assertWritableContact(
      {
        email: changes.email === undefined ? before.email : changes.email,
        phone: changes.phone === undefined ? before.phone : changes.phone,
      },
      id,
    );
    const owner = await this.transactions.run(async (tx) => {
      const updated = await this.owners.update(id, changes, tx);
      await this.record(
        context,
        'owner.updated',
        id,
        { before, after: updated },
        tx,
      );
      return updated;
    });
    return toDetail(owner, await this.owners.findLiveProperties(id));
  }

  /** §4: soft delete, only without live properties. */
  async delete(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<void> {
    const agentId = await this.writerAgentId(user);
    const before = await this.findOwn(agentId, id);
    await this.transactions.run(async (tx) => {
      // Deleted or reassigned since it was read: same answer as unknown.
      if (!(await this.owners.lockForWrite(id, agentId, tx))) {
        throw ownerErrors.notFound();
      }
      ownersPolicy.assertCanDelete(
        await this.owners.countLiveProperties(id, tx),
      );
      await this.owners.softDelete(id, new Date(), tx);
      await this.record(context, 'owner.deleted', id, { before }, tx);
    });
  }

  /**
   * For other modules (properties): true when the owner is the agent's and
   * live, and keeps it so until `tx` ends (owners.md §4, properties.md §2).
   */
  holdOwnOwner(
    ownerId: string,
    agentProfileId: string,
    tx: DbClient,
  ): Promise<boolean> {
    return this.owners.lockForShare(ownerId, agentProfileId, tx);
  }

  /** The owner if the user may see it, else OWNER_NOT_FOUND. */
  private async find(user: AuthUser, id: string): Promise<OwnerRecord> {
    const owner = await this.owners.findInScope(
      id,
      await this.access.scopeFor(user),
    );
    if (!owner) throw ownerErrors.notFound();
    return owner;
  }

  private async writerAgentId(user: AuthUser): Promise<string> {
    return ownersPolicy.writerAgentId(await this.access.scopeFor(user));
  }

  /** The agent's own owner; anyone else's is OWNER_NOT_FOUND. */
  private async findOwn(
    agentProfileId: string,
    id: string,
  ): Promise<OwnerRecord> {
    const owner = await this.owners.findInScope(id, {
      kind: 'agent',
      agentProfileId,
    });
    if (!owner) throw ownerErrors.notFound();
    return owner;
  }

  /** §2 and §3. The unique indexes still catch a concurrent duplicate. */
  private async assertWritableContact(
    contact: ContactKeys,
    ownerId: string | null,
  ): Promise<void> {
    ownersPolicy.assertHasContact(contact);
    if (await this.owners.hasDuplicate(contact, ownerId)) {
      throw ownerErrors.duplicate();
    }
  }

  private record(
    context: RequestContext,
    action: string,
    entityId: string,
    change: { before?: OwnerRecord; after?: OwnerRecord },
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
