import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  forAgent,
  forType,
  OPEN_STAGES,
  type ReportScope,
  within,
} from './report-scope.js';

export interface RevenueRow {
  /** null on the ROLLUP total row. */
  dealType: 'SALE' | 'RENT' | null;
  value: string;
  count: number;
}

export interface StageRow {
  /** null on the ROLLUP total row. */
  stage: string | null;
  count: number;
  value: string;
}

export interface MonthRow {
  month: string;
  value: string;
  count: number;
}

export interface MonthTypeRow extends MonthRow {
  dealType: 'SALE' | 'RENT';
}

export interface TopAgentRow {
  id: string;
  firstName: string;
  lastName: string;
  won: number;
  lost: number;
  value: string;
}

export interface LeadSourceRow {
  id: string | null;
  name: string | null;
  clients: number;
  wonDeals: number;
  wonValue: string;
}

export interface CommissionStatusRow {
  status: string;
  count: number;
  value: string;
}

export interface AgentPerformanceRow {
  id: string;
  firstName: string;
  lastName: string;
  won: number;
  lost: number;
  revenue: string;
  /** Average of closedAt − createdAt for deals won, in days (null: none). */
  avgDaysToClose: number | null;
  viewingsCompleted: number;
  viewedPairs: number;
  viewedPairsWithDeal: number;
  commissionEarned: string;
}

export interface LostReasonRow {
  reason: string;
  count: number;
}

export interface ViewingSummaryRow {
  total: number;
  completed: number;
  cancelled: number;
  noShow: number;
  requested: number;
  confirmed: number;
  averageRating: number | null;
}

export interface BucketRow {
  bucket: number;
  count: number;
}

export interface CommissionAgentRow {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
  count: number;
  value: string;
}

export interface ListingSummaryRow {
  listings: number;
  averageDaysOnMarket: number | null;
  flagged: number;
}

/**
 * The one place agency figures are computed (reports.md §1): the admin
 * dashboard and every report call these, so they always agree. Everything
 * is aggregated in Postgres.
 */
@Injectable()
export class ReportingRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Won value per deal type plus a total row (dealType = null) via ROLLUP. */
  revenueByType(range: DateRange, scope: ReportScope): Promise<RevenueRow[]> {
    return this.prisma.$queryRaw<RevenueRow[]>`
      SELECT d."dealType"::text AS "dealType",
             coalesce(sum(d."finalValue"), 0)::text AS value, count(*)::int AS count
      FROM deals d
      WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
        AND ${within(Prisma.sql`d."closedAt"`, range)}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}
      GROUP BY ROLLUP (d."dealType")`;
  }

  async closedCounts(
    range: DateRange,
    scope: ReportScope,
  ): Promise<{ won: number; lost: number }> {
    const [row] = await this.prisma.$queryRaw<{ won: number; lost: number }[]>`
      SELECT count(*) FILTER (WHERE d.stage = 'WON')::int AS won,
             count(*) FILTER (WHERE d.stage = 'LOST')::int AS lost
      FROM deals d
      WHERE d.stage IN ('WON', 'LOST') AND d."deletedAt" IS NULL
        AND ${within(Prisma.sql`d."closedAt"`, range)}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}`;
    return row ?? { won: 0, lost: 0 };
  }

  async newClients(range: DateRange, scope: ReportScope): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM clients c
      WHERE c."deletedAt" IS NULL AND ${within(Prisma.sql`c."createdAt"`, range)}
        ${forAgent(Prisma.sql`c."assignedAgentId"`, scope)}`;
    return row?.count ?? 0;
  }

  async activeAgents(scope: ReportScope): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM users u
      JOIN agent_profiles p ON p."userId" = u.id
      WHERE u.role = 'AGENT' AND u.status = 'ACTIVE' AND u."deletedAt" IS NULL
        ${forAgent(Prisma.sql`p.id`, scope)}`;
    return row?.count ?? 0;
  }

  /** Open deals per stage plus a total row (stage = null) via ROLLUP. */
  pipelineByStage(scope: ReportScope): Promise<StageRow[]> {
    return this.prisma.$queryRaw<StageRow[]>`
      SELECT d.stage::text AS stage, count(*)::int AS count,
             coalesce(sum(d."expectedValue"), 0)::text AS value
      FROM deals d
      WHERE d.stage::text IN ${OPEN_STAGES} AND d."deletedAt" IS NULL
        AND d.currency = ${scope.currency}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}
      GROUP BY ROLLUP (d.stage)`;
  }

  /** Won value per local month from `since` (dashboard trend). */
  revenueByMonth(
    since: Date,
    timeZone: string,
    scope: ReportScope,
  ): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', d."closedAt" AT TIME ZONE ${timeZone}), 'YYYY-MM') AS month,
             coalesce(sum(d."finalValue"), 0)::text AS value, count(*)::int AS count
      FROM deals d
      WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
        AND d."closedAt" >= ${since}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}
      GROUP BY 1 ORDER BY 1`;
  }

  /** Won value per local month and deal type, within the period (sales report). */
  revenueByMonthAndType(
    range: DateRange,
    timeZone: string,
    scope: ReportScope,
  ): Promise<MonthTypeRow[]> {
    return this.prisma.$queryRaw<MonthTypeRow[]>`
      SELECT to_char(date_trunc('month', d."closedAt" AT TIME ZONE ${timeZone}), 'YYYY-MM') AS month,
             d."dealType"::text AS "dealType",
             coalesce(sum(d."finalValue"), 0)::text AS value, count(*)::int AS count
      FROM deals d
      WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
        AND ${within(Prisma.sql`d."closedAt"`, range)}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}
      GROUP BY 1, 2 ORDER BY 1, 2`;
  }

  topAgents(
    range: DateRange,
    scope: ReportScope,
    limit: number,
  ): Promise<TopAgentRow[]> {
    return this.prisma.$queryRaw<TopAgentRow[]>`
      SELECT u.id, u."firstName", u."lastName",
             count(*) FILTER (WHERE d.stage = 'WON')::int AS won,
             count(*) FILTER (WHERE d.stage = 'LOST')::int AS lost,
             coalesce(sum(d."finalValue") FILTER (
               WHERE d.stage = 'WON' AND d.currency = ${scope.currency}), 0)::text AS value
      FROM deals d
      JOIN agent_profiles p ON p.id = d."agentId"
      JOIN users u ON u.id = p."userId"
      WHERE d.stage IN ('WON', 'LOST') AND d."deletedAt" IS NULL
        AND ${within(Prisma.sql`d."closedAt"`, range)}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}
      GROUP BY u.id, u."firstName", u."lastName"
      HAVING count(*) FILTER (WHERE d.stage = 'WON') > 0
      ORDER BY sum(d."finalValue") FILTER (WHERE d.stage = 'WON') DESC NULLS LAST, u.id
      LIMIT ${limit}`;
  }

  /** New clients and won deals per lead source (null = no source recorded). */
  leadSources(range: DateRange, scope: ReportScope): Promise<LeadSourceRow[]> {
    const clientAgent = forAgent(Prisma.sql`c."assignedAgentId"`, scope);
    const dealAgent = forAgent(Prisma.sql`d."agentId"`, scope);
    const dealType = forType(Prisma.sql`d."dealType"`, scope);
    return this.prisma.$queryRaw<LeadSourceRow[]>`
      WITH new_clients AS (
        SELECT c."leadSourceId" AS source, count(*)::int AS clients FROM clients c
        WHERE c."deletedAt" IS NULL AND ${within(Prisma.sql`c."createdAt"`, range)} ${clientAgent}
        GROUP BY 1
      ), won AS (
        SELECT c."leadSourceId" AS source, count(*)::int AS won_deals,
               coalesce(sum(d."finalValue"), 0) AS won_value
        FROM deals d JOIN clients c ON c.id = d."clientId"
        WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
          AND ${within(Prisma.sql`d."closedAt"`, range)} ${dealAgent} ${dealType}
        GROUP BY 1
      )
      SELECT ls.id, ls.name, coalesce(n.clients, 0)::int AS clients,
             coalesce(w.won_deals, 0)::int AS "wonDeals", coalesce(w.won_value, 0)::text AS "wonValue"
      FROM (SELECT id, name, "sortOrder" FROM lead_sources
            UNION ALL SELECT NULL, NULL, 2147483647) ls
      LEFT JOIN new_clients n ON n.source IS NOT DISTINCT FROM ls.id
      LEFT JOIN won w ON w.source IS NOT DISTINCT FROM ls.id
      WHERE ls.id IS NOT NULL OR n.clients IS NOT NULL OR w.won_deals IS NOT NULL
      ORDER BY 3 DESC, 4 DESC, ls."sortOrder", 2`;
  }

  /** Commissions won in the period, per status (dashboard and report). */
  commissionsByStatus(
    range: DateRange,
    scope: ReportScope,
  ): Promise<CommissionStatusRow[]> {
    return this.prisma.$queryRaw<CommissionStatusRow[]>`
      SELECT c.status::text AS status, count(*)::int AS count,
             coalesce(sum(c.amount), 0)::text AS value
      FROM commissions c
      WHERE c.currency = ${scope.currency} AND ${within(Prisma.sql`c."wonAt"`, range)}
        ${forAgent(Prisma.sql`c."agentId"`, scope)}
        ${forType(Prisma.sql`(CASE c.basis WHEN 'RENTAL' THEN 'RENT' ELSE 'SALE' END)::"ListingType"`, scope)}
      GROUP BY c.status`;
  }

  /** Commissions per agent and status, won in the period (report §7). */
  commissionsByAgent(
    range: DateRange,
    scope: ReportScope,
  ): Promise<CommissionAgentRow[]> {
    return this.prisma.$queryRaw<CommissionAgentRow[]>`
      SELECT u.id, u."firstName", u."lastName", c.status::text AS status,
             count(*)::int AS count, coalesce(sum(c.amount), 0)::text AS value
      FROM commissions c
      JOIN agent_profiles p ON p.id = c."agentId"
      JOIN users u ON u.id = p."userId"
      WHERE c.currency = ${scope.currency} AND ${within(Prisma.sql`c."wonAt"`, range)}
        ${forAgent(Prisma.sql`c."agentId"`, scope)}
        ${forType(Prisma.sql`(CASE c.basis WHEN 'RENTAL' THEN 'RENT' ELSE 'SALE' END)::"ListingType"`, scope)}
      GROUP BY u.id, u."firstName", u."lastName", c.status
      ORDER BY u."lastName", u."firstName", u.id`;
  }

  /** Commissions paid in the period, by payment date (report §7). */
  async commissionsPaidIn(
    range: DateRange,
    scope: ReportScope,
  ): Promise<{ count: number; value: string }> {
    const [row] = await this.prisma.$queryRaw<
      { count: number; value: string }[]
    >`
      SELECT count(*)::int AS count, coalesce(sum(c.amount), 0)::text AS value
      FROM commissions c
      WHERE c.status = 'PAID' AND c.currency = ${scope.currency}
        AND ${within(Prisma.sql`c."paidAt"`, range)}
        ${forAgent(Prisma.sql`c."agentId"`, scope)}
        ${forType(Prisma.sql`(CASE c.basis WHEN 'RENTAL' THEN 'RENT' ELSE 'SALE' END)::"ListingType"`, scope)}`;
    return row ?? { count: 0, value: '0' };
  }

  /** Open deals with no stage change since `before` (stuck deals, report §2). */
  async stuck(
    before: Date,
    scope: ReportScope,
  ): Promise<{ count: number; value: string }> {
    const [row] = await this.prisma.$queryRaw<
      { count: number; value: string }[]
    >`
      SELECT count(*)::int AS count,
             coalesce(sum(d."expectedValue") FILTER (WHERE d.currency = ${scope.currency}), 0)::text AS value
      FROM deals d
      WHERE d.stage::text IN ${OPEN_STAGES} AND d."deletedAt" IS NULL
        AND d."stageChangedAt" <= ${before}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}`;
    return row ?? { count: 0, value: '0' };
  }

  /** Deals lost in the period, per reason (report §2). */
  lostByReason(range: DateRange, scope: ReportScope): Promise<LostReasonRow[]> {
    return this.prisma.$queryRaw<LostReasonRow[]>`
      SELECT coalesce(d."lostReason"::text, 'OTHER') AS reason, count(*)::int AS count
      FROM deals d
      WHERE d.stage = 'LOST' AND d."deletedAt" IS NULL
        AND ${within(Prisma.sql`d."closedAt"`, range)}
        ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}
      GROUP BY 1 ORDER BY 2 DESC, 1`;
  }

  /**
   * Per agent (report §3; decisions): won/lost closed in the period, revenue,
   * average days to close, completed viewings, viewed client + listing pairs
   * and how many have a deal, and commission earned (not cancelled).
   */
  agentPerformance(
    range: DateRange,
    scope: ReportScope,
  ): Promise<AgentPerformanceRow[]> {
    const dealType = forType(Prisma.sql`d."dealType"`, scope);
    const listingType = forType(Prisma.sql`pr."listingType"`, scope);
    return this.prisma.$queryRaw<AgentPerformanceRow[]>`
      WITH closed AS (
        SELECT d."agentId",
          count(*) FILTER (WHERE d.stage = 'WON')::int AS won,
          count(*) FILTER (WHERE d.stage = 'LOST')::int AS lost,
          coalesce(sum(d."finalValue") FILTER (
            WHERE d.stage = 'WON' AND d.currency = ${scope.currency}), 0) AS revenue,
          avg(EXTRACT(EPOCH FROM (d."closedAt" - d."createdAt")) / 86400)
            FILTER (WHERE d.stage = 'WON') AS days
        FROM deals d
        WHERE d.stage IN ('WON', 'LOST') AND d."deletedAt" IS NULL
          AND ${within(Prisma.sql`d."closedAt"`, range)} ${dealType}
        GROUP BY d."agentId"
      ), viewed AS (
        SELECT v."agentId", count(*)::int AS completed,
          count(DISTINCT (v."clientId", v."propertyId"))::int AS pairs,
          count(DISTINCT (v."clientId", v."propertyId")) FILTER (WHERE EXISTS (
            SELECT 1 FROM deals x WHERE x."clientId" = v."clientId"
              AND x."propertyId" = v."propertyId" AND x."deletedAt" IS NULL))::int AS with_deal
        FROM viewings v JOIN properties pr ON pr.id = v."propertyId"
        WHERE v.status = 'COMPLETED' AND ${within(Prisma.sql`v."scheduledAt"`, range)} ${listingType}
        GROUP BY v."agentId"
      ), earned AS (
        SELECT c."agentId", coalesce(sum(c.amount), 0) AS amount
        FROM commissions c
        WHERE c.status <> 'CANCELLED' AND c.currency = ${scope.currency}
          AND ${within(Prisma.sql`c."wonAt"`, range)}
          ${forType(Prisma.sql`(CASE c.basis WHEN 'RENTAL' THEN 'RENT' ELSE 'SALE' END)::"ListingType"`, scope)}
        GROUP BY c."agentId"
      )
      SELECT u.id, u."firstName", u."lastName",
        coalesce(cl.won, 0) AS won, coalesce(cl.lost, 0) AS lost,
        coalesce(cl.revenue, 0)::text AS revenue,
        round(cl.days::numeric, 1)::float8 AS "avgDaysToClose",
        coalesce(vw.completed, 0) AS "viewingsCompleted",
        coalesce(vw.pairs, 0) AS "viewedPairs",
        coalesce(vw.with_deal, 0) AS "viewedPairsWithDeal",
        coalesce(er.amount, 0)::text AS "commissionEarned"
      FROM agent_profiles p
      JOIN users u ON u.id = p."userId"
      LEFT JOIN closed cl ON cl."agentId" = p.id
      LEFT JOIN viewed vw ON vw."agentId" = p.id
      LEFT JOIN earned er ON er."agentId" = p.id
      WHERE u.role = 'AGENT' AND u."deletedAt" IS NULL
        ${forAgent(Prisma.sql`p.id`, scope)}
      ORDER BY coalesce(cl.revenue, 0) DESC, u."lastName", u.id`;
  }

  /** Viewings scheduled in the period, by status, with the average rating. */
  async viewingSummary(
    range: DateRange,
    scope: ReportScope,
  ): Promise<ViewingSummaryRow> {
    const [row] = await this.prisma.$queryRaw<ViewingSummaryRow[]>`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE v.status = 'COMPLETED')::int AS completed,
        count(*) FILTER (WHERE v.status = 'CANCELLED')::int AS cancelled,
        count(*) FILTER (WHERE v.status = 'NO_SHOW')::int AS "noShow",
        count(*) FILTER (WHERE v.status = 'REQUESTED')::int AS requested,
        count(*) FILTER (WHERE v.status = 'CONFIRMED')::int AS confirmed,
        round(avg(v.rating) FILTER (WHERE v.status = 'COMPLETED')::numeric, 2)::float8 AS "averageRating"
      FROM viewings v JOIN properties pr ON pr.id = v."propertyId"
      WHERE ${within(Prisma.sql`v."scheduledAt"`, range)}
        ${forAgent(Prisma.sql`v."agentId"`, scope)} ${forType(Prisma.sql`pr."listingType"`, scope)}`;
    return (
      row ?? {
        total: 0,
        completed: 0,
        cancelled: 0,
        noShow: 0,
        requested: 0,
        confirmed: 0,
        averageRating: null,
      }
    );
  }

  /** Viewings per ISO weekday (1 = Monday) or hour (0–23), in agency time. */
  viewingsBy(
    unit: 'weekday' | 'hour',
    range: DateRange,
    timeZone: string,
    scope: ReportScope,
  ): Promise<BucketRow[]> {
    // A fixed keyword, never user input.
    const field = Prisma.raw(unit === 'weekday' ? 'ISODOW' : 'HOUR');
    return this.prisma.$queryRaw<BucketRow[]>`
      SELECT EXTRACT(${field} FROM v."scheduledAt" AT TIME ZONE ${timeZone})::int AS bucket,
             count(*)::int AS count
      FROM viewings v JOIN properties pr ON pr.id = v."propertyId"
      WHERE ${within(Prisma.sql`v."scheduledAt"`, range)}
        ${forAgent(Prisma.sql`v."agentId"`, scope)} ${forType(Prisma.sql`pr."listingType"`, scope)}
      GROUP BY 1 ORDER BY 1`;
  }

  /**
   * Listings live in the period (decisions): published before its end and
   * not closed before its start; the average days on market and how many
   * have ≥ 5 viewings and no offer.
   */
  async listingSummary(
    range: DateRange,
    now: Date,
    scope: ReportScope,
  ): Promise<ListingSummaryRow> {
    const [row] = await this.prisma.$queryRaw<ListingSummaryRow[]>`
      WITH live AS (${liveListings(range, now, scope)})
      SELECT count(*)::int AS listings,
        round(avg(days_on_market)::numeric, 1)::float8 AS "averageDaysOnMarket",
        count(*) FILTER (WHERE viewings >= 5 AND offers = 0)::int AS flagged
      FROM live`;
    return row ?? { listings: 0, averageDaysOnMarket: null, flagged: 0 };
  }
}

/**
 * The listings of the listings report, one row each, with days on market,
 * viewings and offers in the period. Shared by the summary and the table.
 */
export function liveListings(
  range: DateRange,
  now: Date,
  scope: ReportScope,
): Prisma.Sql {
  return Prisma.sql`
    SELECT p.id, p.title, p.status::text AS status, p."listingType"::text AS "listingType",
      p.price::text AS price, p.currency, p."publishedAt",
      won."closedAt" AS "closedAt", p."agentId",
      floor(EXTRACT(EPOCH FROM (coalesce(won."closedAt", ${now}) - p."publishedAt")) / 86400)::int AS days_on_market,
      (SELECT count(*)::int FROM viewings v WHERE v."propertyId" = p.id
         AND ${within(Prisma.sql`v."scheduledAt"`, range)}) AS viewings,
      (SELECT count(*)::int FROM offers o JOIN deals d ON d.id = o."dealId"
         WHERE d."propertyId" = p.id AND ${within(Prisma.sql`o."createdAt"`, range)}) AS offers
    FROM properties p
    LEFT JOIN LATERAL (
      SELECT max(d."closedAt") AS "closedAt" FROM deals d
      WHERE d."propertyId" = p.id AND d.stage = 'WON' AND d."deletedAt" IS NULL
    ) won ON p.status IN ('SOLD', 'RENTED')
    WHERE p."deletedAt" IS NULL AND p."publishedAt" IS NOT NULL
      AND p."publishedAt" < ${range.end}
      AND (won."closedAt" IS NULL OR won."closedAt" >= ${range.start})
      ${forAgent(Prisma.sql`p."agentId"`, scope)} ${forType(Prisma.sql`p."listingType"`, scope)}`;
}
