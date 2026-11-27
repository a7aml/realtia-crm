import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  FigureQuery,
  MonthRow,
  SummaryRow,
  YearRow,
} from './agent-dashboard.types.js';

/** Open deals (agent-dashboard.md §3, admin.md §5). Constant SQL. */
export const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;
const OPEN_TASKS = Prisma.sql`('TODO','IN_PROGRESS')`;

const inRange = (column: Prisma.Sql, range: DateRange) =>
  Prisma.sql`${column} >= ${range.start} AND ${column} < ${range.end}`;

/**
 * The agent's headline figures, all computed in the database. Each sub-query
 * is served by an index: viewings (agentId, scheduledAt), tasks
 * (assignedToId, status, dueAt), deals (agentId, stage, closedAt), clients
 * (assignedAgentId, createdAt).
 */
@Injectable()
export class AgentFiguresRepository {
  constructor(private readonly prisma: PrismaService) {}

  async summary(query: FigureQuery): Promise<SummaryRow> {
    const { agentProfileId: agent, userId, currency } = query;
    const viewings = Prisma.sql`FROM viewings v WHERE v."agentId" = ${agent}::uuid`;
    const deals = Prisma.sql`FROM deals d WHERE d."agentId" = ${agent}::uuid AND d."deletedAt" IS NULL`;
    const won = (range: DateRange) =>
      Prisma.sql`${deals} AND d.stage = 'WON' AND ${inRange(Prisma.sql`d."closedAt"`, range)}`;
    const leads = (range: DateRange) => Prisma.sql`
      FROM clients c WHERE c."assignedAgentId" = ${agent}::uuid
        AND c."deletedAt" IS NULL AND ${inRange(Prisma.sql`c."createdAt"`, range)}`;
    const completed = (range: DateRange) =>
      Prisma.sql`${viewings} AND v.status = 'COMPLETED' AND ${inRange(Prisma.sql`v."scheduledAt"`, range)}`;
    const [row] = await this.prisma.$queryRaw<SummaryRow[]>`
      SELECT
        (SELECT count(*) ${viewings} AND v.status <> 'CANCELLED'
           AND ${inRange(Prisma.sql`v."scheduledAt"`, query.today)})::int AS "todayViewings",
        (SELECT count(*) FROM tasks t WHERE t."assignedToId" = ${userId}::uuid
           AND t.status::text IN ${OPEN_TASKS} AND t."dueAt" < ${query.today.end})::int AS "todayTasks",
        (SELECT count(*) ${deals} AND d.stage::text IN ${OPEN_STAGES})::int AS "openDeals",
        (SELECT coalesce(sum(d."expectedValue"), 0) ${deals}
           AND d.stage::text IN ${OPEN_STAGES} AND d.currency = ${currency})::numeric(16,2)::text AS "openValue",
        (SELECT count(*) ${completed(query.period)})::int AS "viewingsCompleted",
        (SELECT count(*) ${viewings} AND v.status IN ('REQUESTED','CONFIRMED')
           AND v."scheduledAt" >= ${query.now} AND v."scheduledAt" < ${query.period.end})::int AS "viewingsUpcoming",
        (SELECT count(*) ${completed(query.previous)})::int AS "viewingsCompletedBefore",
        (SELECT count(*) ${leads(query.period)})::int AS "newLeads",
        (SELECT count(*) ${leads(query.previous)})::int AS "newLeadsBefore",
        (SELECT count(*) ${won(query.period)})::int AS "wonCount",
        (SELECT coalesce(sum(d."finalValue"), 0) ${won(query.period)}
           AND d.currency = ${currency})::numeric(16,2)::text AS "wonValue",
        (SELECT count(*) ${won(query.previous)})::int AS "wonCountBefore",
        (SELECT coalesce(sum(d."finalValue"), 0) ${won(query.previous)}
           AND d.currency = ${currency})::numeric(16,2)::text AS "wonValueBefore"`;
    if (!row) throw new Error('Agent summary query returned no row');
    return row;
  }

  /** Deals won in the range (agency currency for the value). */
  async wonIn(
    agentProfileId: string,
    range: DateRange,
    currency: string,
  ): Promise<YearRow> {
    const [row] = await this.prisma.$queryRaw<YearRow[]>`
      SELECT count(*)::int AS count,
             coalesce(sum(d."finalValue") FILTER (WHERE d.currency = ${currency}), 0)::numeric(16,2)::text AS value
      FROM deals d
      WHERE d."agentId" = ${agentProfileId}::uuid AND d."deletedAt" IS NULL
        AND d.stage = 'WON' AND ${inRange(Prisma.sql`d."closedAt"`, range)}`;
    return row ?? { count: 0, value: '0.00' };
  }

  /**
   * Commissions not paid yet (PENDING + APPROVED, commissions.md decisions),
   * agency currency. Uses commissions (agentId, status, wonAt).
   */
  async unpaidCommission(
    agentProfileId: string,
    currency: string,
  ): Promise<YearRow> {
    const [row] = await this.prisma.$queryRaw<YearRow[]>`
      SELECT count(*)::int AS count,
             coalesce(sum(c.amount) FILTER (WHERE c.currency = ${currency}), 0)::numeric(16,2)::text AS value
      FROM commissions c
      WHERE c."agentId" = ${agentProfileId}::uuid
        AND c.status IN ('PENDING', 'APPROVED')`;
    return row ?? { count: 0, value: '0.00' };
  }

  /** Won deals per local calendar month since `since` (months with none are absent). */
  wonByMonth(
    agentProfileId: string,
    since: Date,
    query: { currency: string; timeZone: string },
  ): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', d."closedAt" AT TIME ZONE ${query.timeZone}), 'YYYY-MM') AS month,
             count(*)::int AS count,
             coalesce(sum(d."finalValue") FILTER (WHERE d.currency = ${query.currency}), 0)::numeric(16,2)::text AS value
      FROM deals d
      WHERE d."agentId" = ${agentProfileId}::uuid AND d."deletedAt" IS NULL
        AND d.stage = 'WON' AND d."closedAt" >= ${since}
      GROUP BY 1
      ORDER BY 1`;
  }
}
