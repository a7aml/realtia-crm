import { Injectable } from '@nestjs/common';
import {
  CommissionCancelReason,
  CommissionStatus,
  NotificationType,
} from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  localDateAt,
  type DateRange,
  resolvePeriod,
  startOfLocalDay,
} from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import type { RecordScope } from '../access/record-scope.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { canTransition, isAdjustable } from './commission-status.machine.js';
import type {
  AdjustCommissionDto,
  CancelCommissionDto,
  CommissionIdsDto,
  PayCommissionsDto,
} from './dto/commission-input.dto.js';
import type {
  CommissionBatchDto,
  CommissionDetailDto,
  CommissionListResponseDto,
  CommissionTotalsDto,
} from './dto/commission-responses.dto.js';
import type {
  CommissionFiltersDto,
  ListCommissionsQueryDto,
} from './dto/list-commissions-query.dto.js';
import { commissionErrors } from './commissions.errors.js';
import {
  toAuditSnapshot,
  toCommissionDetail,
  toCommissionDto,
} from './commissions.mapper.js';
import { CommissionsRepository } from './commissions.repository.js';
import type { CommissionCore, CommissionFilters } from './commissions.types.js';

const ENTITY = 'Commission';

/** "YYYY-MM-DD" as a local calendar date. */
function parseDay(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return { year: year ?? 0, month: month ?? 0, day: day ?? 0 };
}

/**
 * Commissions (docs/business/commissions.md). Admins see and run all of
 * them; an agent reads their own. Every write is audited, in the same
 * transaction; bulk writes are all-or-nothing.
 */
@Injectable()
export class CommissionsService {
  constructor(
    private readonly commissions: CommissionsRepository,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly config: AppConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    user: AuthUser,
    query: ListCommissionsQueryDto,
  ): Promise<CommissionListResponseDto> {
    const scope = await this.access.scopeFor(user);
    const { rows, total } = await this.commissions.list({
      ...this.filters(scope, query),
      status: query.status,
      sort: query.sort,
      order: query.order,
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: rows.map((row) => toCommissionDto(row, scope)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /** §5: pending, approved and paid (and cancelled) for the filters. */
  async totals(
    user: AuthUser,
    query: CommissionFiltersDto,
  ): Promise<CommissionTotalsDto> {
    const scope = await this.access.scopeFor(user);
    const currency = this.config.agency.currency;
    const rows = await this.commissions.totals(
      this.filters(scope, query),
      currency,
    );
    const of = (status: CommissionStatus) => {
      const row = rows.find((item) => item.status === status);
      return {
        count: row?.count ?? 0,
        amount: { amount: row?.total ?? '0', currency },
      };
    };
    return {
      pending: of(CommissionStatus.PENDING),
      approved: of(CommissionStatus.APPROVED),
      paid: of(CommissionStatus.PAID),
      cancelled: of(CommissionStatus.CANCELLED),
    };
  }

  async get(user: AuthUser, id: string): Promise<CommissionDetailDto> {
    const scope = await this.access.scopeFor(user);
    return this.detail(scope, id);
  }

  /** §4: PENDING → APPROVED, one or many. */
  async approve(
    input: CommissionIdsDto,
    context: RequestContext,
  ): Promise<CommissionBatchDto> {
    const at = new Date();
    await this.transactions.run(async (tx) => {
      const rows = await this.lockAll(input.ids, CommissionStatus.APPROVED, tx);
      await this.commissions.approve(input.ids, context.actorId, at, tx);
      await this.recordEach(context, 'commission.approved', rows, tx);
    });
    return this.batch(input.ids);
  }

  /** §4: APPROVED → PAID with one date (not in the future) and reference. */
  async pay(
    input: PayCommissionsDto,
    context: RequestContext,
  ): Promise<CommissionBatchDto> {
    const timeZone = this.config.agency.timeZone;
    const paidOn = parseDay(input.paidAt);
    const today = localDateAt(new Date(), timeZone);
    const paidAt = startOfLocalDay(paidOn, timeZone);
    if (paidAt.getTime() > startOfLocalDay(today, timeZone).getTime()) {
      throw commissionErrors.paidAtInvalid();
    }
    await this.transactions.run(async (tx) => {
      const rows = await this.lockAll(input.ids, CommissionStatus.PAID, tx);
      await this.commissions.pay(
        input.ids,
        {
          paidAt,
          paymentReference: input.paymentReference,
          byId: context.actorId,
        },
        tx,
      );
      await this.recordEach(context, 'commission.paid', rows, tx);
    });
    return this.batch(input.ids);
  }

  /** §4: a new amount (≥ 0) with a reason, while PENDING or APPROVED. */
  async adjust(
    id: string,
    input: AdjustCommissionDto,
    context: RequestContext,
  ): Promise<CommissionDetailDto> {
    await this.transactions.run(async (tx) => {
      const [before] = await this.lockAll([id], null, tx);
      if (!before) throw commissionErrors.notFound();
      if (!isAdjustable(before.status)) {
        throw commissionErrors.notAdjustable(before.status);
      }
      await this.commissions.adjust(
        before,
        {
          newAmount: input.amount,
          reason: input.reason,
          byId: context.actorId,
          at: new Date(),
        },
        tx,
      );
      await this.audit.record(
        context,
        {
          action: 'commission.adjusted',
          entityType: ENTITY,
          entityId: id,
          before: toAuditSnapshot(before),
          after: {
            ...toAuditSnapshot({ ...before, amount: input.amount }),
            reason: input.reason,
          },
        },
        tx,
      );
      await this.notifyAgent(id, 'adjusted', context, tx);
    });
    return this.detail({ kind: 'agency' }, id);
  }

  /** §4: PENDING or APPROVED → CANCELLED with a reason (OTHER needs a note). */
  async cancel(
    id: string,
    input: CancelCommissionDto,
    context: RequestContext,
  ): Promise<CommissionDetailDto> {
    const note = input.note ?? null;
    if (input.reason === CommissionCancelReason.OTHER && !note) {
      throw commissionErrors.cancelNoteRequired();
    }
    await this.transactions.run(async (tx) => {
      const [before] = await this.lockAll([id], CommissionStatus.CANCELLED, tx);
      if (!before) throw commissionErrors.notFound();
      await this.commissions.cancel(
        id,
        { reason: input.reason, note, at: new Date() },
        tx,
      );
      await this.audit.record(
        context,
        {
          action: 'commission.cancelled',
          entityType: ENTITY,
          entityId: id,
          before: toAuditSnapshot(before),
          after: {
            ...toAuditSnapshot({
              ...before,
              status: CommissionStatus.CANCELLED,
            }),
            reason: input.reason,
            note,
          },
        },
        tx,
      );
      await this.notifyAgent(id, 'cancelled', context, tx);
    });
    return this.detail({ kind: 'agency' }, id);
  }

  /**
   * Locks every id; an unknown id answers 404 naming it, and one in the
   * wrong status refuses the whole batch (decision: all-or-nothing).
   */
  private async lockAll(
    ids: string[],
    to: CommissionStatus | null,
    tx: DbClient,
  ): Promise<CommissionCore[]> {
    const rows = await this.commissions.lockMany(ids, tx);
    const found = new Set(rows.map((row) => row.id));
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length > 0) throw commissionErrors.notFound(missing);
    if (to) {
      const refused = rows.filter((row) => !canTransition(row.status, to));
      if (refused.length > 0) {
        throw commissionErrors.invalidTransition(to, refused);
      }
    }
    return rows;
  }

  private async recordEach(
    context: RequestContext,
    action: string,
    rows: CommissionCore[],
    tx: DbClient,
  ): Promise<void> {
    const to =
      action === 'commission.approved'
        ? CommissionStatus.APPROVED
        : CommissionStatus.PAID;
    for (const row of rows) {
      await this.audit.record(
        context,
        {
          action,
          entityType: ENTITY,
          entityId: row.id,
          before: toAuditSnapshot(row),
          after: toAuditSnapshot({ ...row, status: to }),
        },
        tx,
      );
      await this.notifyAgent(
        row.id,
        to === CommissionStatus.APPROVED ? 'approved' : 'paid',
        context,
        tx,
      );
    }
  }

  /** notifications.md §2: the commission's agent hears of every change. */
  private async notifyAgent(
    commissionId: string,
    change: 'approved' | 'paid' | 'adjusted' | 'cancelled',
    context: RequestContext,
    tx: DbClient,
  ): Promise<void> {
    const [row] = await tx.$queryRaw<{ userId: string; title: string }[]>`
      SELECT a."userId", p.title FROM commissions m
      JOIN agent_profiles a ON a.id = m."agentId"
      JOIN deals d ON d.id = m."dealId"
      JOIN properties p ON p.id = d."propertyId"
      WHERE m.id = ${commissionId}::uuid`;
    if (!row) return;
    await this.notifications.notify(tx, {
      userId: row.userId,
      actorId: context.actorId,
      type: NotificationType.COMMISSION_UPDATED,
      title: `Your commission on ${row.title} was ${change}`,
      link: '/commissions',
    });
  }

  private async batch(ids: string[]): Promise<CommissionBatchDto> {
    const scope: RecordScope = { kind: 'agency' };
    const rows = await Promise.all(
      ids.map((id) => this.commissions.findReadable(id, scope)),
    );
    return {
      items: rows.flatMap((row) => (row ? [toCommissionDto(row, scope)] : [])),
    };
  }

  private async detail(
    scope: RecordScope,
    id: string,
  ): Promise<CommissionDetailDto> {
    const row = await this.commissions.findReadable(id, scope);
    if (!row) throw commissionErrors.notFound();
    const [adjustments, history] = await Promise.all([
      this.commissions.adjustments(id),
      this.commissions.history(id),
    ]);
    return toCommissionDetail(row, scope, adjustments, history);
  }

  /** §5: period by won date in agency time; agents always see their own. */
  private filters(
    scope: RecordScope,
    query: CommissionFiltersDto,
  ): CommissionFilters {
    const range = this.period(query);
    return {
      scope,
      agentId: query.agentId,
      basis: query.basis,
      wonFrom: range?.start,
      wonTo: range?.end,
    };
  }

  private period(query: CommissionFiltersDto): DateRange | null {
    if (query.period === 'all') return null;
    if (query.period === 'custom' && (!query.from || !query.to)) {
      throw commissionErrors.invalidPeriod(
        'A custom range needs a start and an end date.',
      );
    }
    try {
      return resolvePeriod(
        { preset: query.period, from: query.from, to: query.to },
        new Date(),
        this.config.agency.timeZone,
      );
    } catch {
      throw commissionErrors.invalidPeriod(
        'The end date must not be before the start date.',
      );
    }
  }
}
