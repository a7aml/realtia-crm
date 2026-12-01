import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { NotificationType, UserStatus } from '../../generated/prisma/client.js';
import type { AuditContext } from '../../common/auth/request-context.decorator.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { reassignErrors } from './reassignment.errors.js';
import {
  type Dependents,
  ReassignmentRepository,
  type Stamped,
} from './reassignment.repository.js';
import type {
  Conflict,
  ConflictDecision,
  MoveReport,
  Plan,
  ReassignTarget,
  Root,
  TargetAgent,
} from './reassignment.types.js';

const byId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Hash of the target and every affected row with its updatedAt. */
function snapshotOf(
  target: TargetAgent,
  stamps: { type: string; rows: Stamped[] }[],
): string {
  const hash = createHash('sha256').update(`target:${target.profileId}\n`);
  for (const { type, rows } of stamps) {
    for (const row of [...rows].sort(byId)) {
      hash.update(`${type}:${row.id}:${row.updatedAt.toISOString()}\n`);
    }
  }
  return hash.digest('hex');
}

/**
 * Plans and moves work between agents (docs/business/reassignment.md). The
 * same plan serves the preview, the one-transaction confirm and each batch
 * of a queued job, so they always agree on what moves.
 */
@Injectable()
export class ReassignmentEngine {
  constructor(
    private readonly repository: ReassignmentRepository,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /** §3: the target must be an ACTIVE agent. */
  async target(userId: string, db: DbClient): Promise<TargetAgent> {
    const agent = await this.repository.agentByUser(userId, db);
    if (!agent || agent.status !== UserStatus.ACTIVE) {
      throw reassignErrors.invalidTarget('Choose an active agent to move to.');
    }
    return agent;
  }

  /** The source agent of mode 2, by user id (any status: often suspended). */
  async source(userId: string, db: DbClient): Promise<string> {
    const agent = await this.repository.agentByUser(userId, db);
    if (!agent) throw reassignErrors.sourceNotFound();
    return agent.profileId;
  }

  /** The roots a request names, checked against the target (§3). */
  async roots(
    request: ReassignTarget,
    target: TargetAgent,
    db: DbClient,
  ): Promise<Root[]> {
    if (request.mode === 'ALL_FROM_AGENT') {
      if (request.fromAgentProfileId === target.profileId) {
        throw reassignErrors.invalidTarget(
          'Choose another agent than the one the work comes from.',
        );
      }
      return this.repository.rootsOfAgent(request.fromAgentProfileId, db);
    }
    const roots = await this.repository.selectedRoots(
      request.clientIds,
      request.ownerIds,
      db,
    );
    const found = new Set(roots.map((root) => root.id));
    const missing = [...request.clientIds, ...request.ownerIds].filter(
      (id) => !found.has(id),
    );
    if (missing.length > 0) throw reassignErrors.recordNotFound(missing);
    // Decision: a record already with the target is refused, by name.
    const already = roots.filter(
      (root) => root.agentProfileId === target.profileId,
    );
    if (already.length > 0) {
      throw reassignErrors.invalidTarget(
        'Some records already belong to this agent.',
        already.map((root) => root.name),
      );
    }
    return roots;
  }

  /** Everything that moves with `roots`, the conflicts and the snapshot. */
  async plan(
    roots: Root[],
    target: TargetAgent,
    now: Date,
    db: DbClient,
  ): Promise<Plan> {
    const clientIds = roots.filter((r) => r.kind === 'client').map((r) => r.id);
    const ownerIds = roots.filter((r) => r.kind === 'owner').map((r) => r.id);
    const [dependents, rootStamps] = await Promise.all([
      this.repository.dependents(clientIds, ownerIds, now, db),
      this.repository.rootStamps(clientIds, ownerIds, db),
    ]);
    const conflicts = await this.conflicts(dependents, roots, target, db);
    const clashStamps = await this.repository.viewingStamps(
      conflicts.map((conflict) => conflict.clashesWith.id),
      db,
    );
    return {
      roots,
      clientIds,
      ownerIds,
      propertyIds: dependents.properties.map((row) => row.id),
      dealIds: dependents.deals.map((row) => row.id),
      viewings: dependents.viewings,
      taskIds: dependents.tasks.map((row) => row.id),
      conflicts,
      snapshot: snapshotOf(target, [
        { type: 'root', rows: rootStamps },
        { type: 'property', rows: dependents.properties },
        { type: 'deal', rows: dependents.deals },
        { type: 'viewing', rows: dependents.viewings },
        { type: 'task', rows: dependents.tasks },
        { type: 'clash', rows: clashStamps },
      ]),
    };
  }

  /** §3: every conflict needs KEEP or CANCEL. */
  assertDecisions(
    conflicts: Conflict[],
    decisions: Map<string, ConflictDecision>,
  ): void {
    const missing = conflicts
      .map((conflict) => conflict.viewingId)
      .filter((id) => !decisions.has(id));
    if (missing.length > 0)
      throw reassignErrors.conflictDecisionRequired(missing);
  }

  /**
   * Moves a plan (the caller holds the locks, in its transaction). A
   * conflict decided CANCEL is cancelled ("Reassigned") and stays with the
   * old agent; any other conflict moves (KEEP). One audit row per root.
   */
  async execute(
    plan: Plan,
    target: TargetAgent,
    decisions: Map<string, ConflictDecision>,
    context: AuditContext,
    tx: DbClient,
  ): Promise<MoveReport> {
    const cancel = new Set(
      plan.conflicts
        .map((conflict) => conflict.viewingId)
        .filter((id) => decisions.get(id) === 'CANCEL'),
    );
    const moving = plan.viewings.filter((viewing) => !cancel.has(viewing.id));
    await this.repository.move(
      {
        clientIds: plan.clientIds,
        ownerIds: plan.ownerIds,
        propertyIds: plan.propertyIds,
        dealIds: plan.dealIds,
        viewingIds: moving.map((viewing) => viewing.id),
        cancelViewingIds: [...cancel],
        taskIds: plan.taskIds,
      },
      target,
      tx,
    );
    for (const root of plan.roots) {
      await this.audit.record(
        context,
        {
          action: `${root.kind}.reassigned`,
          entityType: root.kind === 'client' ? 'Client' : 'Owner',
          entityId: root.id,
          before: { assignedAgentId: root.agentProfileId },
          after: { assignedAgentId: target.profileId },
        },
        tx,
      );
    }
    return {
      clients: plan.clientIds.length,
      owners: plan.ownerIds.length,
      properties: plan.propertyIds.length,
      openDeals: plan.dealIds.length,
      upcomingViewings: moving.length,
      openTasks: plan.taskIds.length,
      cancelledViewings: cancel.size,
    };
  }

  /**
   * §3: the summary row, and a notification for every agent involved
   * (notifications.md §2): the new agent, and each previous agent.
   */
  async recordSummary(
    summary: {
      id: string;
      mode: ReassignTarget['mode'];
      fromAgentProfileIds: string[];
      target: TargetAgent;
      report: MoveReport;
    },
    context: AuditContext,
    tx: DbClient,
  ): Promise<void> {
    const from = [...new Set(summary.fromAgentProfileIds)].sort();
    await this.audit.record(
      context,
      {
        action: 'reassignment.completed',
        entityType: 'Reassignment',
        entityId: summary.id,
        before: { fromAgentProfileIds: from.join(',') },
        after: {
          toAgentProfileId: summary.target.profileId,
          mode: summary.mode,
          ...summary.report,
        },
      },
      tx,
    );
    const { clients, owners } = summary.report;
    const records = describeRecords(clients, owners);
    const targetName = `${summary.target.firstName} ${summary.target.lastName}`;
    await this.notifications.notify(tx, {
      userId: summary.target.userId,
      actorId: context.actorId,
      type: NotificationType.REASSIGNMENT,
      title: `${records} reassigned to you`,
      body: 'With their open work: listings, deals, viewings and tasks.',
      link: clients > 0 ? '/clients' : '/owners',
      dedupeKey: `reassignment:${summary.id}`,
    });
    const previous = await this.repository.userIdsOf(from, tx);
    for (const userId of new Set(previous.values())) {
      if (userId === summary.target.userId) continue;
      await this.notifications.notify(tx, {
        userId,
        actorId: context.actorId,
        type: NotificationType.REASSIGNMENT,
        title: `${records} moved to ${targetName}`,
        body: 'Your history with them stays with you.',
        link: '/dashboard',
        dedupeKey: `reassignment:${summary.id}`,
      });
    }
  }

  private async conflicts(
    dependents: Dependents,
    roots: Root[],
    target: TargetAgent,
    db: DbClient,
  ): Promise<Conflict[]> {
    const clashes = await this.repository.calendarClashes(
      dependents.viewings.map((viewing) => viewing.id),
      target.profileId,
      db,
    );
    const names = new Map(roots.map((root) => [root.id, root.name]));
    const seen = new Set<string>();
    const conflicts: Conflict[] = [];
    for (const clash of clashes) {
      if (seen.has(clash.viewingId)) continue;
      seen.add(clash.viewingId);
      const viewing = dependents.viewings.find((v) => v.id === clash.viewingId);
      if (!viewing) continue;
      conflicts.push({
        viewingId: viewing.id,
        scheduledAt: viewing.scheduledAt,
        durationMinutes: viewing.durationMinutes,
        propertyTitle: viewing.propertyTitle,
        clientName: names.get(viewing.clientId) ?? '',
        clashesWith: {
          id: clash.clashId,
          scheduledAt: clash.clashScheduledAt,
          propertyTitle: clash.clashPropertyTitle,
        },
      });
    }
    return conflicts;
  }
}

/** "3 clients and 1 owner", for notification titles. */
function describeRecords(clients: number, owners: number): string {
  const part = (count: number, word: string) =>
    `${count} ${word}${count === 1 ? '' : 's'}`;
  if (clients > 0 && owners > 0) {
    return `${part(clients, 'client')} and ${part(owners, 'owner')}`;
  }
  return owners > 0 ? part(owners, 'owner') : part(clients, 'client');
}
