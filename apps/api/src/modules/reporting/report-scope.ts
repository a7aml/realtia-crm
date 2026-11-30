import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';

/**
 * What every report and dashboard query is filtered by (reports.md §1–§2).
 * `agentProfileId` is null for "all agents" (admins only); for an agent it
 * is always their own profile, set by the service, never by the request.
 */
export interface ReportScope {
  /** Agency currency: money totals count it only. */
  currency: string;
  agentProfileId: string | null;
  /** SALE or RENT; null for both. */
  dealType: 'SALE' | 'RENT' | null;
}

/** `AND column = agent` when the scope is one agent. */
export const forAgent = (column: Prisma.Sql, scope: ReportScope): Prisma.Sql =>
  scope.agentProfileId
    ? Prisma.sql`AND ${column} = ${scope.agentProfileId}::uuid`
    : Prisma.empty;

/** `AND column = type` when the scope is one deal (or listing) type. */
export const forType = (column: Prisma.Sql, scope: ReportScope): Prisma.Sql =>
  scope.dealType
    ? Prisma.sql`AND ${column} = ${scope.dealType}::"ListingType"`
    : Prisma.empty;

/** `column` within [start, end). */
export const within = (column: Prisma.Sql, range: DateRange): Prisma.Sql =>
  Prisma.sql`${column} >= ${range.start} AND ${column} < ${range.end}`;

export const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;
