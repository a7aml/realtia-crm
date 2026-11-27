import { Injectable } from '@nestjs/common';
import {
  CommissionCancelReason,
  CommissionStatus,
  Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import type {
  AdjustmentRow,
  CommissionCore,
  CommissionFilters,
  CommissionListQuery,
  CommissionRow,
  HistoryRow,
  StatusTotalRow,
} from './commissions.types.js';

const COLUMNS = Prisma.sql`
  c.id, c.status, c.amount::text AS amount, c.currency,
  c.rate::text AS rate, c.basis, c."wonAt", c."approvedAt", c."paidAt",
  c."paymentReference", c."cancelledAt", c."cancelReason", c."cancelNote",
  c."createdAt",
  c."agentId" AS "agentProfileId", au.id AS "agentId",
  au."firstName" AS "agentFirstName", au."lastName" AS "agentLastName",
  d.id AS "dealId", d."dealType", d."finalValue"::text AS "finalValue",
  p.id AS "propertyId", p.title AS "propertyTitle",
  cl."firstName" AS "clientFirstName", cl."lastName" AS "clientLastName"`;

const FROM = Prisma.sql`
  FROM commissions c
  JOIN agent_profiles a ON a.id = c."agentId"
  JOIN users au ON au.id = a."userId"
  JOIN deals d ON d.id = c."dealId"
  JOIN properties p ON p.id = d."propertyId"
  JOIN clients cl ON cl.id = d."clientId"`;

const SORT_COLUMNS = {
  wonAt: Prisma.sql`c."wonAt"`,
  amount: Prisma.sql`c.amount`,
  status: Prisma.sql`c.status`,
};

/** Admins read all; an agent reads only their own (commissions.md §5). */
function readable(scope: RecordScope): Prisma.Sql {
  return scope.kind === 'agency'
    ? Prisma.sql`TRUE`
    : Prisma.sql`c."agentId" = ${scope.agentProfileId}::uuid`;
}

function conditions(
  filters: CommissionFilters & { status?: CommissionStatus },
): Prisma.Sql {
  const list = [readable(filters.scope)];
  if (filters.scope.kind === 'agency' && filters.agentId) {
    list.push(Prisma.sql`a."userId" = ${filters.agentId}::uuid`);
  }
  if (filters.status) {
    list.push(Prisma.sql`c.status = ${filters.status}::"CommissionStatus"`);
  }
  if (filters.basis) {
    list.push(Prisma.sql`c.basis = ${filters.basis}::"CommissionBasis"`);
  }
  if (filters.wonFrom) list.push(Prisma.sql`c."wonAt" >= ${filters.wonFrom}`);
  if (filters.wonTo) list.push(Prisma.sql`c."wonAt" < ${filters.wonTo}`);
  return Prisma.join(list, ' AND ');
}

@Injectable()
export class CommissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Uses commissions (agentId, status, wonAt) or (status, wonAt). */
  async list(
    query: CommissionListQuery,
  ): Promise<{ rows: CommissionRow[]; total: number }> {
    const where = conditions(query);
    const direction =
      query.order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<CommissionRow[]>`
        SELECT ${COLUMNS} ${FROM}
        WHERE ${where}
        ORDER BY ${SORT_COLUMNS[query.sort]} ${direction} NULLS LAST, c.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** Count and total per status, in the agency currency. */
  totals(
    filters: CommissionFilters,
    currency: string,
  ): Promise<StatusTotalRow[]> {
    return this.prisma.$queryRaw<StatusTotalRow[]>`
      SELECT c.status, count(*)::int AS count,
             coalesce(sum(c.amount) FILTER (WHERE c.currency = ${currency}), 0)::text AS total
      ${FROM}
      WHERE ${conditions(filters)}
      GROUP BY c.status`;
  }

  async findReadable(
    id: string,
    scope: RecordScope,
    db: DbClient = this.prisma,
  ): Promise<CommissionRow | null> {
    const rows = await db.$queryRaw<CommissionRow[]>`
      SELECT ${COLUMNS} ${FROM}
      WHERE c.id = ${id}::uuid AND ${readable(scope)}`;
    return rows[0] ?? null;
  }

  /** Locks the commissions in id order (no deadlocks between batches). */
  lockMany(ids: string[], db: DbClient): Promise<CommissionCore[]> {
    return db.$queryRaw<CommissionCore[]>`
      SELECT id, status, amount::text AS amount FROM commissions
      WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
      ORDER BY id
      FOR UPDATE`;
  }

  async approve(
    ids: string[],
    byId: string,
    at: Date,
    db: DbClient,
  ): Promise<void> {
    await db.commission.updateMany({
      where: { id: { in: ids } },
      data: {
        status: CommissionStatus.APPROVED,
        approvedAt: at,
        approvedById: byId,
      },
    });
  }

  async pay(
    ids: string[],
    payment: { paidAt: Date; paymentReference: string; byId: string },
    db: DbClient,
  ): Promise<void> {
    await db.commission.updateMany({
      where: { id: { in: ids } },
      data: {
        status: CommissionStatus.PAID,
        paidAt: payment.paidAt,
        paymentReference: payment.paymentReference,
        paidById: payment.byId,
      },
    });
  }

  async adjust(
    commission: CommissionCore,
    change: { newAmount: string; reason: string; byId: string; at: Date },
    db: DbClient,
  ): Promise<void> {
    await db.commission.update({
      where: { id: commission.id },
      data: { amount: change.newAmount },
    });
    await db.commissionAdjustment.create({
      data: {
        commissionId: commission.id,
        oldAmount: commission.amount,
        newAmount: change.newAmount,
        reason: change.reason,
        adjustedById: change.byId,
        adjustedAt: change.at,
      },
    });
  }

  async cancel(
    id: string,
    cancel: { reason: CommissionCancelReason; note: string | null; at: Date },
    db: DbClient,
  ): Promise<void> {
    await db.commission.update({
      where: { id },
      data: {
        status: CommissionStatus.CANCELLED,
        cancelledAt: cancel.at,
        cancelReason: cancel.reason,
        cancelNote: cancel.note,
      },
    });
  }

  adjustments(commissionId: string): Promise<AdjustmentRow[]> {
    return this.prisma.$queryRaw<AdjustmentRow[]>`
      SELECT j.id, j."oldAmount"::text AS "oldAmount",
             j."newAmount"::text AS "newAmount", j.reason, j."adjustedAt",
             u.id AS "adjustedById", u."firstName" AS "adjustedByFirstName",
             u."lastName" AS "adjustedByLastName"
      FROM commission_adjustments j
      LEFT JOIN users u ON u.id = j."adjustedById"
      WHERE j."commissionId" = ${commissionId}::uuid
      ORDER BY j."adjustedAt" DESC, j.id DESC`;
  }

  /** The commission audit trail (decision: status history comes from it). */
  history(commissionId: string): Promise<HistoryRow[]> {
    return this.prisma.$queryRaw<HistoryRow[]>`
      SELECT l.id, l.action, l."createdAt", l.changes,
             u.id AS "actorId", u."firstName" AS "actorFirstName",
             u."lastName" AS "actorLastName"
      FROM audit_logs l
      LEFT JOIN users u ON u.id = l."actorId"
      WHERE l."entityType" = 'Commission' AND l."entityId" = ${commissionId}::uuid
      ORDER BY l."createdAt" DESC, l.id DESC`;
  }
}
