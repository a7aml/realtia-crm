import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { liveListings } from './reporting.repository.js';
import {
  forAgent,
  forType,
  OPEN_STAGES,
  type ReportScope,
  within,
} from './report-scope.js';

/** A page for the screens, or a cursor batch for the CSV job (by id). */
export type RowWindow =
  | {
      kind: 'page';
      page: number;
      pageSize: number;
      sort: string;
      order: 'asc' | 'desc';
    }
  | { kind: 'cursor'; after: string | null; limit: number };

export interface WonDealRow {
  id: string;
  closedAt: Date;
  dealType: string;
  finalValue: string | null;
  currency: string;
  propertyTitle: string;
  clientName: string;
  agentName: string;
}

export interface StuckDealRow {
  id: string;
  stage: string;
  stageChangedAt: Date;
  daysInStage: number;
  expectedValue: string | null;
  currency: string;
  propertyTitle: string;
  clientName: string;
  agentName: string;
}

export interface ListingRow {
  id: string;
  title: string;
  status: string;
  listingType: string;
  price: string;
  currency: string;
  publishedAt: Date;
  closedAt: Date | null;
  daysOnMarket: number;
  viewings: number;
  offers: number;
  agentName: string;
}

export interface ViewingRow {
  id: string;
  scheduledAt: Date;
  status: string;
  rating: number | null;
  propertyTitle: string;
  clientName: string;
  agentName: string;
}

/** Sort keys each table allows, mapped to SQL (DTOs allowlist the keys). */
export const SORTS = {
  sales: {
    closedAt: Prisma.sql`d."closedAt"`,
    value: Prisma.sql`d."finalValue"`,
  },
  stuck: {
    daysInStage: Prisma.sql`d."stageChangedAt"`,
    value: Prisma.sql`d."expectedValue"`,
  },
  listings: {
    daysOnMarket: Prisma.sql`days_on_market`,
    viewings: Prisma.sql`viewings`,
    offers: Prisma.sql`offers`,
    title: Prisma.sql`title`,
  },
  viewings: {
    scheduledAt: Prisma.sql`v."scheduledAt"`,
    rating: Prisma.sql`v.rating`,
  },
} as const;
export type SortTable = keyof typeof SORTS;

/** ORDER BY and LIMIT for a window; days in stage sorts oldest change first. */
function windowSql(
  table: SortTable,
  window: RowWindow,
  idColumn: Prisma.Sql,
): { where: Prisma.Sql; tail: Prisma.Sql } {
  if (window.kind === 'cursor') {
    return {
      where: window.after
        ? Prisma.sql`AND ${idColumn} > ${window.after}::uuid`
        : Prisma.empty,
      tail: Prisma.sql`ORDER BY ${idColumn} LIMIT ${window.limit}`,
    };
  }
  const columns: Record<string, Prisma.Sql> = SORTS[table];
  const column = columns[window.sort] ?? Object.values(columns)[0];
  // Days in stage grow as stageChangedAt gets older: flip the order.
  const flip = table === 'stuck' && window.sort === 'daysInStage';
  const ascending = (window.order === 'asc') !== flip;
  return {
    where: Prisma.empty,
    tail: Prisma.sql`ORDER BY ${column} ${ascending ? Prisma.sql`ASC` : Prisma.sql`DESC`} NULLS LAST, ${idColumn}
      LIMIT ${window.pageSize} OFFSET ${(window.page - 1) * window.pageSize}`,
  };
}

const NAMES = Prisma.sql`
  JOIN properties p ON p.id = d."propertyId"
  JOIN clients c ON c.id = d."clientId"
  JOIN agent_profiles a ON a.id = d."agentId"
  JOIN users au ON au.id = a."userId"`;

/**
 * The rows under each report (reports.md §3): paged for the screens and
 * read in id order by the CSV job. Scope is always in the WHERE clause.
 */
@Injectable()
export class ReportRowsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async wonDeals(range: DateRange, scope: ReportScope, window: RowWindow) {
    const where = Prisma.sql`d.stage = 'WON' AND d."deletedAt" IS NULL
      AND ${within(Prisma.sql`d."closedAt"`, range)}
      ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}`;
    const { where: after, tail } = windowSql('sales', window, Prisma.sql`d.id`);
    return this.run<WonDealRow>(
      Prisma.sql`
        SELECT d.id, d."closedAt", d."dealType"::text AS "dealType",
          d."finalValue"::text AS "finalValue", d.currency, p.title AS "propertyTitle",
          c."firstName" || ' ' || c."lastName" AS "clientName",
          au."firstName" || ' ' || au."lastName" AS "agentName"
        FROM deals d ${NAMES} WHERE ${where} ${after} ${tail}`,
      Prisma.sql`SELECT count(*)::int AS total FROM deals d WHERE ${where}`,
      window,
    );
  }

  async stuckDeals(
    before: Date,
    now: Date,
    scope: ReportScope,
    window: RowWindow,
  ) {
    const where = Prisma.sql`d.stage::text IN ${OPEN_STAGES} AND d."deletedAt" IS NULL
      AND d."stageChangedAt" <= ${before}
      ${forAgent(Prisma.sql`d."agentId"`, scope)} ${forType(Prisma.sql`d."dealType"`, scope)}`;
    const { where: after, tail } = windowSql('stuck', window, Prisma.sql`d.id`);
    return this.run<StuckDealRow>(
      Prisma.sql`
        SELECT d.id, d.stage::text AS stage, d."stageChangedAt",
          floor(EXTRACT(EPOCH FROM (${now} - d."stageChangedAt")) / 86400)::int AS "daysInStage",
          d."expectedValue"::text AS "expectedValue", d.currency, p.title AS "propertyTitle",
          c."firstName" || ' ' || c."lastName" AS "clientName",
          au."firstName" || ' ' || au."lastName" AS "agentName"
        FROM deals d ${NAMES} WHERE ${where} ${after} ${tail}`,
      Prisma.sql`SELECT count(*)::int AS total FROM deals d WHERE ${where}`,
      window,
    );
  }

  async listings(
    range: DateRange,
    now: Date,
    scope: ReportScope,
    window: RowWindow,
  ) {
    const { where: after, tail } = windowSql(
      'listings',
      window,
      Prisma.sql`l.id`,
    );
    return this.run<ListingRow>(
      Prisma.sql`
        SELECT l.id, l.title, l.status, l."listingType", l.price, l.currency,
          l."publishedAt", l."closedAt", l.days_on_market AS "daysOnMarket",
          l.viewings, l.offers, au."firstName" || ' ' || au."lastName" AS "agentName"
        FROM (${liveListings(range, now, scope)}) l
        LEFT JOIN agent_profiles a ON a.id = l."agentId"
        LEFT JOIN users au ON au.id = a."userId"
        WHERE TRUE ${after} ${tail}`,
      Prisma.sql`SELECT count(*)::int AS total FROM (${liveListings(range, now, scope)}) l`,
      window,
    );
  }

  async viewings(range: DateRange, scope: ReportScope, window: RowWindow) {
    const where = Prisma.sql`${within(Prisma.sql`v."scheduledAt"`, range)}
      ${forAgent(Prisma.sql`v."agentId"`, scope)} ${forType(Prisma.sql`p."listingType"`, scope)}`;
    const { where: after, tail } = windowSql(
      'viewings',
      window,
      Prisma.sql`v.id`,
    );
    return this.run<ViewingRow>(
      Prisma.sql`
        SELECT v.id, v."scheduledAt", v.status::text AS status, v.rating,
          p.title AS "propertyTitle",
          c."firstName" || ' ' || c."lastName" AS "clientName",
          au."firstName" || ' ' || au."lastName" AS "agentName"
        FROM viewings v
        JOIN properties p ON p.id = v."propertyId"
        JOIN clients c ON c.id = v."clientId"
        JOIN agent_profiles a ON a.id = v."agentId"
        JOIN users au ON au.id = a."userId"
        WHERE ${where} ${after} ${tail}`,
      Prisma.sql`SELECT count(*)::int AS total FROM viewings v
        JOIN properties p ON p.id = v."propertyId" WHERE ${where}`,
      window,
    );
  }

  /** Rows of the window; the total only for pages (the job counts first). */
  private async run<T>(
    rows: Prisma.Sql,
    count: Prisma.Sql,
    window: RowWindow,
  ): Promise<{ rows: T[]; total: number }> {
    if (window.kind === 'cursor') {
      return { rows: await this.prisma.$queryRaw<T[]>(rows), total: -1 };
    }
    const [list, totals] = await Promise.all([
      this.prisma.$queryRaw<T[]>(rows),
      this.prisma.$queryRaw<{ total: number }[]>(count),
    ]);
    return { rows: list, total: totals[0]?.total ?? 0 };
  }
}
