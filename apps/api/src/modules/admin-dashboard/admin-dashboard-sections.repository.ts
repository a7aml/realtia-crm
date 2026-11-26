import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Scope } from './admin-dashboard.repository.js';

const forAgent = (column: Prisma.Sql, scope: Scope) =>
  scope.agentProfileId
    ? Prisma.sql`AND ${column} = ${scope.agentProfileId}::uuid`
    : Prisma.empty;

export interface MonthRow {
  month: string;
  value: string;
  count: number;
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

export interface CommissionRow {
  status: string;
  count: number;
  value: string;
}

export interface ActivityRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: Date;
  actorFirstName: string | null;
  actorLastName: string | null;
  /** The account's current name, when the entity is a user that still exists. */
  entityFirstName: string | null;
  entityLastName: string | null;
  changes: Prisma.JsonValue;
}

/** Chart and list sections of the admin dashboard (database aggregates). */
@Injectable()
export class AdminDashboardSectionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Won value per month in agency time, from `since` until now. */
  revenueByMonth(
    since: Date,
    timeZone: string,
    scope: Scope,
  ): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', d."closedAt" AT TIME ZONE ${timeZone}), 'YYYY-MM') AS month,
             coalesce(sum(d."finalValue"), 0)::text AS value, count(*)::int AS count
      FROM deals d
      WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
        AND d."closedAt" >= ${since} ${forAgent(Prisma.sql`d."agentId"`, scope)}
      GROUP BY 1 ORDER BY 1`;
  }

  topAgents(
    range: DateRange,
    scope: Scope,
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
        AND d."closedAt" >= ${range.start} AND d."closedAt" < ${range.end}
        ${forAgent(Prisma.sql`d."agentId"`, scope)}
      GROUP BY u.id, u."firstName", u."lastName"
      HAVING count(*) FILTER (WHERE d.stage = 'WON') > 0
      ORDER BY sum(d."finalValue") FILTER (WHERE d.stage = 'WON') DESC NULLS LAST, u.id
      LIMIT ${limit}`;
  }

  /** New clients and won deals per lead source (null = no source recorded). */
  leadSources(range: DateRange, scope: Scope): Promise<LeadSourceRow[]> {
    const clientAgent = forAgent(Prisma.sql`c."assignedAgentId"`, scope);
    const dealAgent = forAgent(Prisma.sql`d."agentId"`, scope);
    return this.prisma.$queryRaw<LeadSourceRow[]>`
      WITH new_clients AS (
        SELECT c."leadSourceId" AS source, count(*)::int AS clients FROM clients c
        WHERE c."deletedAt" IS NULL
          AND c."createdAt" >= ${range.start} AND c."createdAt" < ${range.end} ${clientAgent}
        GROUP BY 1
      ), won AS (
        SELECT c."leadSourceId" AS source, count(*)::int AS won_deals,
               coalesce(sum(d."finalValue"), 0) AS won_value
        FROM deals d JOIN clients c ON c.id = d."clientId"
        WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
          AND d."closedAt" >= ${range.start} AND d."closedAt" < ${range.end} ${dealAgent}
        GROUP BY 1
      )
      SELECT ls.id, ls.name, coalesce(n.clients, 0)::int AS clients,
             coalesce(w.won_deals, 0)::int AS "wonDeals", coalesce(w.won_value, 0)::text AS "wonValue"
      FROM (SELECT id, name FROM lead_sources UNION ALL SELECT NULL, NULL) ls
      LEFT JOIN new_clients n ON n.source IS NOT DISTINCT FROM ls.id
      LEFT JOIN won w ON w.source IS NOT DISTINCT FROM ls.id
      WHERE ls.id IS NOT NULL OR n.clients IS NOT NULL OR w.won_deals IS NOT NULL
      ORDER BY 3 DESC, 4 DESC, 2`;
  }

  commissionsByStatus(
    range: DateRange,
    scope: Scope,
  ): Promise<CommissionRow[]> {
    return this.prisma.$queryRaw<CommissionRow[]>`
      SELECT c.status::text AS status, count(*)::int AS count,
             coalesce(sum(c.amount), 0)::text AS value
      FROM commissions c
      WHERE c.currency = ${scope.currency}
        AND c."createdAt" >= ${range.start} AND c."createdAt" < ${range.end}
        ${forAgent(Prisma.sql`c."agentId"`, scope)}
      GROUP BY c.status`;
  }

  recentActivity(limit: number): Promise<ActivityRow[]> {
    return this.prisma.$queryRaw<ActivityRow[]>`
      SELECT a.id, a.action, a."entityType", a."entityId", a."createdAt", a.changes,
             u."firstName" AS "actorFirstName", u."lastName" AS "actorLastName",
             e."firstName" AS "entityFirstName", e."lastName" AS "entityLastName"
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a."actorId"
      LEFT JOIN users e ON a."entityType" = 'User' AND e.id = a."entityId"
      ORDER BY a."createdAt" DESC
      LIMIT ${limit}`;
  }
}
