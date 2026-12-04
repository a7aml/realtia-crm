import { Injectable } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service.js';
import {
  NotificationType,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ClientsService } from '../clients/clients.service.js';
import { DealEvents } from '../deals/deal-events.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import {
  type ChangeViewingStatusDto,
  type CreateViewingDto,
  DEFAULT_DURATION,
  type RescheduleViewingDto,
  type ViewingFeedbackDto,
} from './dto/viewing-input.dto.js';
import type { ListViewingsQueryDto } from './dto/list-viewings-query.dto.js';
import type {
  ViewingDto,
  ViewingListResponseDto,
} from './dto/viewing-responses.dto.js';
import { viewingErrors } from './viewings.errors.js';
import { toAuditSnapshot, toViewingDto } from './viewings.mapper.js';
import { viewingsPolicy } from './viewings.policy.js';
import { ViewingsRepository } from './viewings.repository.js';
import type { ViewingRow } from './viewings.types.js';

const ENTITY = 'Viewing';
const MINUTE_MS = 60_000;

/** Turns the other module's "not found" into this module's answer. */
async function mapNotFound<T>(
  work: Promise<T>,
  code: string,
  replacement: () => AppException,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof AppException && error.code === code) {
      throw replacement();
    }
    throw error;
  }
}

/** How a status reads in a notification title. */
const STATUS_WORDS: Record<ViewingStatus, string> = {
  REQUESTED: 'requested',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'marked as no-show',
};

/** The status changes a client is told of (client-portal.md §4). */
const CLIENT_HEARS: ViewingStatus[] = [
  ViewingStatus.CONFIRMED,
  ViewingStatus.CANCELLED,
  ViewingStatus.COMPLETED,
];

/** "12 Dec 2026, 2:30 pm" in agency time (viewings.md §6). */
const OWNER_TIME = new Intl.DateTimeFormat('en-SG', {
  timeZone: 'Asia/Singapore',
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Viewings (docs/business/viewings.md). Agents book their own; admins read. */
@Injectable()
export class ViewingsService {
  constructor(
    private readonly viewings: ViewingsRepository,
    private readonly access: AccessService,
    private readonly clients: ClientsService,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly dealEvents: DealEvents,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    user: AuthUser,
    query: ListViewingsQueryDto,
  ): Promise<ViewingListResponseDto> {
    const scope = await this.access.scopeFor(user);
    const { rows, total } = await this.viewings.list({ ...query, scope });
    const now = new Date();
    return {
      items: rows.map((row) => toViewingDto(row, scope, now)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async get(user: AuthUser, id: string): Promise<ViewingDto> {
    const scope = await this.access.scopeFor(user);
    const row = await this.viewings.findReadable(id, scope);
    if (!row) throw viewingErrors.notFound();
    return toViewingDto(row, scope, new Date());
  }

  /**
   * §3: own client, open listing (own or shared), future time, no overlap
   * for the agent or the listing; a LEAD client becomes ACTIVE. Locks are
   * taken in one order (agent → property → client) to avoid deadlocks.
   */
  async create(
    user: AuthUser,
    input: CreateViewingDto,
    context: RequestContext,
  ): Promise<ViewingDto> {
    const agentId = await this.writerAgentId(user);
    viewingsPolicy.assertFuture(input.scheduledAt, new Date());
    const durationMinutes = input.durationMinutes ?? DEFAULT_DURATION;
    return this.writeAndShow(agentId, async (tx) => {
      await this.holdSlot(agentId, input.propertyId, tx);
      await mapNotFound(
        this.clients.holdForViewing(input.clientId, agentId, context, tx),
        'CLIENT_NOT_FOUND',
        viewingErrors.clientInvalid,
      );
      await this.assertFree(agentId, input, durationMinutes, null, tx);
      const id = await this.viewings.create(
        {
          agentId,
          clientId: input.clientId,
          propertyId: input.propertyId,
          scheduledAt: input.scheduledAt,
          durationMinutes,
          notes: input.notes ?? null,
        },
        tx,
      );
      // Links the client's open deal on the listing; NEW → VIEWING (deals.md §3).
      await this.dealEvents.viewingCreated(
        { id, clientId: input.clientId, propertyId: input.propertyId },
        context,
        tx,
      );
      const created = await this.viewings.findById(id, tx);
      await this.record(context, 'viewing.created', id, { after: created }, tx);
      await this.notifyListingAgent(
        input.propertyId,
        context,
        NotificationType.VIEWING_REQUESTED,
        (title) => `Viewing booked on ${title}`,
        tx,
      );
      await this.notifyOwner(created, context, 'booked', tx);
      return created;
    });
  }

  /** §4: a requested or confirmed viewing moves, with the same checks. */
  async reschedule(
    user: AuthUser,
    id: string,
    input: RescheduleViewingDto,
    context: RequestContext,
  ): Promise<ViewingDto> {
    const agentId = await this.writerAgentId(user);
    viewingsPolicy.assertFuture(input.scheduledAt, new Date());
    const current = await this.viewings.findReadable(id, {
      kind: 'agent',
      agentProfileId: agentId,
    });
    if (!current || current.agentProfileId !== agentId) {
      throw viewingErrors.notFound();
    }
    const durationMinutes = input.durationMinutes ?? current.durationMinutes;
    return this.writeAndShow(agentId, async (tx) => {
      await this.holdSlot(agentId, current.propertyId, tx);
      const before = await this.lockOwn(id, agentId, tx);
      viewingsPolicy.assertReschedulable(before.status);
      await this.assertFree(
        agentId,
        { propertyId: before.propertyId, scheduledAt: input.scheduledAt },
        durationMinutes,
        id,
        tx,
      );
      await this.viewings.reschedule(
        id,
        input.scheduledAt,
        durationMinutes,
        tx,
      );
      const after = await this.viewings.findById(id, tx);
      await this.record(
        context,
        'viewing.rescheduled',
        id,
        { before, after },
        tx,
      );
      await this.notifyClient(
        after,
        context,
        `Your viewing of ${after.propertyTitle} moved to a new time`,
        tx,
      );
      await this.notifyOwner(after, context, 'rescheduled', tx);
      return after;
    });
  }

  /** §4: the state machine; cancelling needs a reason. */
  async changeStatus(
    user: AuthUser,
    id: string,
    input: ChangeViewingStatusDto,
    context: RequestContext,
  ): Promise<ViewingDto> {
    const agentId = await this.writerAgentId(user);
    const reason = input.cancelReason ?? null;
    return this.writeAndShow(agentId, async (tx) => {
      const before = await this.lockOwn(id, agentId, tx);
      viewingsPolicy.assertTransition(before, input.status, reason, new Date());
      const cancelReason =
        input.status === ViewingStatus.CANCELLED ? reason : before.cancelReason;
      await this.viewings.setStatus(id, input.status, cancelReason, tx);
      const after = await this.viewings.findById(id, tx);
      await this.record(
        context,
        'viewing.status_changed',
        id,
        { before, after },
        tx,
      );
      await this.notifyListingAgent(
        before.propertyId,
        context,
        NotificationType.VIEWING_UPDATED,
        (title) => `Viewing ${STATUS_WORDS[input.status]} on ${title}`,
        tx,
      );
      // client-portal.md §4: confirmed, cancelled or completed.
      if (CLIENT_HEARS.includes(input.status)) {
        await this.notifyClient(
          after,
          context,
          `Your viewing of ${after.propertyTitle} was ${STATUS_WORDS[input.status]}`,
          tx,
        );
        // owner-portal.md §4: the same changes reach the owner.
        await this.notifyOwner(after, context, STATUS_WORDS[input.status], tx);
      }
      return after;
    });
  }

  /**
   * client-portal.md §3: a client asks to view a listing. It is a
   * REQUESTED viewing for their agent, with the agent's own checks (future
   * time, bookable listing, free calendar). A client with no agent yet gets
   * the listing's agent at that moment.
   */
  async requestByClient(
    clientId: string,
    input: { propertyId: string; scheduledAt: Date },
    context: RequestContext,
  ): Promise<ViewingRow> {
    viewingsPolicy.assertFuture(input.scheduledAt, new Date());
    return this.transactions.run(async (tx) => {
      const agentId = await this.agentForClient(
        clientId,
        input.propertyId,
        context,
        tx,
      );
      await this.holdSlot(agentId, input.propertyId, tx);
      await mapNotFound(
        this.clients.holdForViewing(clientId, agentId, context, tx),
        'CLIENT_NOT_FOUND',
        viewingErrors.clientInvalid,
      );
      await this.assertFree(agentId, input, DEFAULT_DURATION, null, tx);
      const id = await this.viewings.create(
        {
          agentId,
          clientId,
          propertyId: input.propertyId,
          scheduledAt: input.scheduledAt,
          durationMinutes: DEFAULT_DURATION,
          notes: null,
        },
        tx,
      );
      await this.dealEvents.viewingCreated(
        { id, clientId, propertyId: input.propertyId },
        context,
        tx,
      );
      const created = await this.viewings.findById(id, tx);
      await this.record(context, 'viewing.created', id, { after: created }, tx);
      await this.notifyAgents(
        created,
        context,
        NotificationType.VIEWING_REQUESTED,
        `${created.clientFirstName} ${created.clientLastName} requested a viewing of ${created.propertyTitle}`,
        tx,
      );
      await this.notifyOwner(created, context, 'booked', tx);
      return created;
    });
  }

  /**
   * client-portal.md §3: a client cancels their own requested or confirmed
   * viewing, before it starts, with a reason.
   */
  async cancelByClient(
    clientId: string,
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<ViewingRow> {
    return this.transactions.run(async (tx) => {
      const found = await this.viewings.findReadable(id, { kind: 'agency' });
      if (!found || found.clientId !== clientId) throw viewingErrors.notFound();
      const before = await this.lockOwn(id, found.agentProfileId, tx);
      const now = new Date();
      // Clients cancel only before it starts (client-portal.md §3).
      if (before.scheduledAt.getTime() <= now.getTime()) {
        throw viewingErrors.invalidTransition(
          before.status,
          ViewingStatus.CANCELLED,
        );
      }
      viewingsPolicy.assertTransition(
        before,
        ViewingStatus.CANCELLED,
        reason,
        now,
      );
      await this.viewings.setStatus(id, ViewingStatus.CANCELLED, reason, tx);
      const after = await this.viewings.findById(id, tx);
      await this.record(
        context,
        'viewing.status_changed',
        id,
        { before, after },
        tx,
      );
      await this.notifyAgents(
        after,
        context,
        NotificationType.VIEWING_UPDATED,
        `${after.clientFirstName} ${after.clientLastName} cancelled the viewing of ${after.propertyTitle}`,
        tx,
      );
      await this.notifyOwner(after, context, 'cancelled', tx);
      return after;
    });
  }

  /** §4: feedback and a 1–5 rating, once completed. */
  async saveFeedback(
    user: AuthUser,
    id: string,
    input: ViewingFeedbackDto,
    context: RequestContext,
  ): Promise<ViewingDto> {
    const agentId = await this.writerAgentId(user);
    return this.writeAndShow(agentId, async (tx) => {
      const before = await this.lockOwn(id, agentId, tx);
      viewingsPolicy.assertFeedbackAllowed(before.status);
      await this.viewings.setFeedback(id, input.feedback, input.rating, tx);
      const after = await this.viewings.findById(id, tx);
      await this.record(
        context,
        'viewing.feedback_saved',
        id,
        { before, after },
        tx,
      );
      return after;
    });
  }

  /**
   * The client's agent; a client with none takes the listing's agent
   * (client-portal.md decisions), audited as an assignment.
   */
  private async agentForClient(
    clientId: string,
    propertyId: string,
    context: RequestContext,
    tx: DbClient,
  ): Promise<string> {
    const [client] = await tx.$queryRaw<
      { assignedAgentId: string | null }[]
    >`SELECT "assignedAgentId" FROM clients
      WHERE id = ${clientId}::uuid AND "deletedAt" IS NULL FOR UPDATE`;
    if (!client) throw viewingErrors.clientInvalid();
    if (client.assignedAgentId) return client.assignedAgentId;
    const [listing] = await tx.$queryRaw<{ agentId: string | null }[]>`
      SELECT "agentId" FROM properties
      WHERE id = ${propertyId}::uuid AND "deletedAt" IS NULL`;
    if (!listing?.agentId) throw viewingErrors.propertyUnavailable();
    await tx.client.update({
      where: { id: clientId },
      data: { assignedAgentId: listing.agentId },
    });
    await this.audit.record(
      context,
      {
        action: 'client.assigned',
        entityType: 'Client',
        entityId: clientId,
        before: { assignedAgentId: null },
        after: { assignedAgentId: listing.agentId, by: 'viewing request' },
      },
      tx,
    );
    return listing.agentId;
  }

  /**
   * The booking agent and, when someone else, the listing agent hear what
   * the client did (client-portal.md §4).
   */
  private async notifyAgents(
    viewing: ViewingRow,
    context: RequestContext,
    type: NotificationType,
    title: string,
    tx: DbClient,
  ): Promise<void> {
    const agents = await tx.$queryRaw<{ userId: string }[]>`
      SELECT DISTINCT a."userId" FROM agent_profiles a
      WHERE a.id IN (${viewing.agentProfileId}::uuid,
                     ${viewing.propertyAgentProfileId ?? viewing.agentProfileId}::uuid)`;
    for (const agent of agents) {
      await this.notifications.notify(tx, {
        userId: agent.userId,
        actorId: context.actorId,
        type,
        title,
        link: `/viewings`,
      });
    }
  }

  /**
   * owner-portal.md §4: the listing's owner hears of viewings on it, with
   * the time but never the client.
   */
  private notifyOwner(
    viewing: ViewingRow,
    context: RequestContext,
    words: string,
    tx: DbClient,
  ): Promise<void> {
    const when = OWNER_TIME.format(viewing.scheduledAt);
    return this.notifications.notifyPropertyOwner(tx, {
      propertyId: viewing.propertyId,
      actorId: context.actorId,
      type: NotificationType.VIEWING_UPDATED,
      title: (title) =>
        words === 'booked' || words === 'rescheduled'
          ? `A viewing of ${title} is ${words} for ${when}`
          : `The viewing of ${title} on ${when} was ${words}`,
      link: '/owner/viewings',
    });
  }

  private notifyClient(
    viewing: ViewingRow,
    context: RequestContext,
    title: string,
    tx: DbClient,
  ): Promise<void> {
    return this.notifications.notifyClient(tx, {
      clientId: viewing.clientId,
      actorId: context.actorId,
      type: NotificationType.VIEWING_UPDATED,
      title,
      link: '/portal/viewings',
    });
  }

  /** Locks the agent's calendar, then the listing (open for viewings). */
  private async holdSlot(
    agentId: string,
    propertyId: string,
    tx: DbClient,
  ): Promise<void> {
    await this.viewings.lockAgentCalendar(agentId, tx);
    const property = await mapNotFound(
      this.properties.holdForViewing(propertyId, agentId, tx),
      'PROPERTY_NOT_FOUND',
      viewingErrors.propertyUnavailable,
    );
    viewingsPolicy.assertBookable(property.status);
  }

  private async assertFree(
    agentId: string,
    input: { propertyId: string; scheduledAt: Date },
    durationMinutes: number,
    excludeId: string | null,
    tx: DbClient,
  ): Promise<void> {
    const start = input.scheduledAt;
    const end = new Date(start.getTime() + durationMinutes * MINUTE_MS);
    const busy = await this.viewings.hasOverlap(
      {
        agentProfileId: agentId,
        propertyId: input.propertyId,
        start,
        end,
        excludeId,
      },
      tx,
    );
    if (busy) throw viewingErrors.timeConflict();
  }

  private async lockOwn(
    id: string,
    agentId: string,
    tx: DbClient,
  ): Promise<ViewingRow> {
    const row = await this.viewings.lockOwn(id, agentId, tx);
    if (!row) throw viewingErrors.notFound();
    return row;
  }

  private async writeAndShow(
    agentId: string,
    work: (tx: DbClient) => Promise<ViewingRow>,
  ): Promise<ViewingDto> {
    const row = await this.transactions.run(work);
    return toViewingDto(
      row,
      { kind: 'agent', agentProfileId: agentId },
      new Date(),
    );
  }

  private async writerAgentId(user: AuthUser): Promise<string> {
    return viewingsPolicy.writerAgentId(await this.access.scopeFor(user));
  }

  /**
   * notifications.md §2: another agent's viewing on your listing. The
   * listing agent is skipped when they made the change themselves.
   */
  private async notifyListingAgent(
    propertyId: string,
    context: RequestContext,
    type: NotificationType,
    title: (listing: string) => string,
    tx: DbClient,
  ): Promise<void> {
    const [listing] = await tx.$queryRaw<{ userId: string; title: string }[]>`
      SELECT a."userId", p.title FROM properties p
      JOIN agent_profiles a ON a.id = p."agentId"
      WHERE p.id = ${propertyId}::uuid`;
    if (!listing) return;
    await this.notifications.notify(tx, {
      userId: listing.userId,
      actorId: context.actorId,
      type,
      title: title(listing.title),
      link: `/properties/${propertyId}`,
    });
  }

  private record(
    context: RequestContext,
    action: string,
    entityId: string,
    change: { before?: ViewingRow; after?: ViewingRow },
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
