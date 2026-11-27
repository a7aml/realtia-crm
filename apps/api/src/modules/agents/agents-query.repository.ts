import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  AgentListFilter,
  AgentListRow,
  AgentSort,
  AgentStatsRow,
} from './agents.types.js';

// Constant SQL fragments (never user input).
const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;

// Allowlisted sort columns (security rules §3: no user strings as columns).
const SORT_COLUMNS: Record<AgentSort, Prisma.Sql> = {
  // One expression, so the direction applies to the whole name (as shown).
  name: Prisma.sql`lower(u."firstName" || ' ' || u."lastName")`,
  createdAt: Prisma.sql`u."createdAt"`,
  wonValue: Prisma.sql`"wonThisMonth"`,
};

/** Same expression as users_search_trgm_idx, so the index is used. */
const SEARCH_EXPRESSION = Prisma.sql`lower(u."firstName" || ' ' || u."lastName" || ' ' || u.email || ' ' || coalesce(u.phone, ''))`;

export interface ListQuery extends AgentListFilter {
  month: DateRange;
  currency: string;
}

/** Read-only aggregate queries for agents (all math in the database). */
@Injectable()
export class AgentsQueryRepository {
  constructor(private readonly prisma: PrismaService) {}

  private where(query: ListQuery): Prisma.Sql {
    const conditions = [
      Prisma.sql`u.role = 'AGENT'`,
      Prisma.sql`u."deletedAt" IS NULL`,
    ];
    if (query.status) {
      conditions.push(Prisma.sql`u.status = ${query.status}::"UserStatus"`);
    }
    if (query.search) {
      conditions.push(
        Prisma.sql`${SEARCH_EXPRESSION} LIKE ${containsPattern(query.search)} ESCAPE '\\'`,
      );
    }
    return Prisma.join(conditions, ' AND ');
  }

  async list(
    query: ListQuery,
  ): Promise<{ rows: AgentListRow[]; total: number }> {
    const direction =
      query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const where = this.where(query);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<AgentListRow[]>`
        SELECT u.id, p.id AS "profileId", u."firstName", u."lastName", u.email, u.phone,
               u.status, u."lastLoginAt", u."createdAt", p."licenseNumber",
               to_char(p."saleCommissionRate", 'FM990.00') AS "saleCommissionRate",
               to_char(p."rentalCommissionRate", 'FM990.00') AS "rentalCommissionRate",
               coalesce(open_deals.count, 0)::int AS "activeDeals",
               coalesce(won.value, 0)::text AS "wonThisMonth"
        FROM users u
        JOIN agent_profiles p ON p."userId" = u.id
        LEFT JOIN LATERAL (
          SELECT count(*) AS count FROM deals d
          WHERE d."agentId" = p.id AND d."deletedAt" IS NULL AND d.stage::text IN ${OPEN_STAGES}
        ) open_deals ON true
        LEFT JOIN LATERAL (
          SELECT sum(d."finalValue") AS value FROM deals d
          WHERE d."agentId" = p.id AND d.stage = 'WON' AND d."deletedAt" IS NULL
            AND d.currency = ${query.currency}
            AND d."closedAt" >= ${query.month.start} AND d."closedAt" < ${query.month.end}
        ) won ON true
        WHERE ${where}
        ORDER BY ${SORT_COLUMNS[query.sort]} ${direction}, u.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM users u WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  async stats(
    profileId: string,
    periods: { month: DateRange; year: DateRange; currency: string },
  ): Promise<AgentStatsRow> {
    const { month, year, currency } = periods;
    const won = (range: DateRange) => Prisma.sql`
      FROM deals d WHERE d."agentId" = ${profileId}::uuid AND d.stage = 'WON'
        AND d."deletedAt" IS NULL AND d.currency = ${currency}
        AND d."closedAt" >= ${range.start} AND d."closedAt" < ${range.end}`;
    const pending = Prisma.sql`
      FROM commissions c WHERE c."agentId" = ${profileId}::uuid
        AND c.status = 'PENDING' AND c.currency = ${currency}`;
    const [row] = await this.prisma.$queryRaw<AgentStatsRow[]>`
      SELECT
        (SELECT count(*) FROM clients c WHERE c."assignedAgentId" = ${profileId}::uuid
           AND c."deletedAt" IS NULL AND c.status::text IN ('LEAD','ACTIVE'))::int AS "activeClients",
        (SELECT count(*) FROM deals d WHERE d."agentId" = ${profileId}::uuid
           AND d."deletedAt" IS NULL AND d.stage::text IN ${OPEN_STAGES})::int AS "activeDeals",
        (SELECT count(*) ${won(month)})::int AS "wonMonthCount",
        (SELECT coalesce(sum(d."finalValue"), 0) ${won(month)})::text AS "wonMonthValue",
        (SELECT count(*) ${won(year)})::int AS "wonYearCount",
        (SELECT coalesce(sum(d."finalValue"), 0) ${won(year)})::text AS "wonYearValue",
        (SELECT count(*) ${pending})::int AS "pendingCommissionCount",
        (SELECT coalesce(sum(c.amount), 0) ${pending})::text AS "pendingCommissionValue"`;
    if (!row) {
      throw new Error('Agent stats query returned no row');
    }
    return row;
  }
}
