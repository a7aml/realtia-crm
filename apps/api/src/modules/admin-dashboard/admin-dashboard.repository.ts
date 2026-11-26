import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/** Filters every query takes: agency currency and an optional agent. */
export interface Scope {
  currency: string;
  /** AgentProfile id; null = all agents. */
  agentProfileId: string | null;
}

const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;

const forAgent = (column: Prisma.Sql, scope: Scope) =>
  scope.agentProfileId
    ? Prisma.sql`AND ${column} = ${scope.agentProfileId}::uuid`
    : Prisma.empty;

const closedIn = (range: DateRange) =>
  Prisma.sql`d."closedAt" >= ${range.start} AND d."closedAt" < ${range.end}`;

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

/** KPI and pipeline aggregates. All arithmetic happens in Postgres. */
@Injectable()
export class AdminDashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Won value per deal type plus a total row (dealType = null) via ROLLUP. */
  revenueByType(range: DateRange, scope: Scope): Promise<RevenueRow[]> {
    return this.prisma.$queryRaw<RevenueRow[]>`
      SELECT d."dealType"::text AS "dealType",
             coalesce(sum(d."finalValue"), 0)::text AS value, count(*)::int AS count
      FROM deals d
      WHERE d.stage = 'WON' AND d."deletedAt" IS NULL AND d.currency = ${scope.currency}
        AND ${closedIn(range)} ${forAgent(Prisma.sql`d."agentId"`, scope)}
      GROUP BY ROLLUP (d."dealType")`;
  }

  async closedCounts(
    range: DateRange,
    scope: Scope,
  ): Promise<{ won: number; lost: number }> {
    const [row] = await this.prisma.$queryRaw<{ won: number; lost: number }[]>`
      SELECT count(*) FILTER (WHERE d.stage = 'WON')::int AS won,
             count(*) FILTER (WHERE d.stage = 'LOST')::int AS lost
      FROM deals d
      WHERE d.stage IN ('WON', 'LOST') AND d."deletedAt" IS NULL
        AND ${closedIn(range)} ${forAgent(Prisma.sql`d."agentId"`, scope)}`;
    return row ?? { won: 0, lost: 0 };
  }

  async newClients(range: DateRange, scope: Scope): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM clients c
      WHERE c."deletedAt" IS NULL
        AND c."createdAt" >= ${range.start} AND c."createdAt" < ${range.end}
        ${forAgent(Prisma.sql`c."assignedAgentId"`, scope)}`;
    return row?.count ?? 0;
  }

  async activeAgents(scope: Scope): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM users u
      JOIN agent_profiles p ON p."userId" = u.id
      WHERE u.role = 'AGENT' AND u.status = 'ACTIVE' AND u."deletedAt" IS NULL
        ${forAgent(Prisma.sql`p.id`, scope)}`;
    return row?.count ?? 0;
  }

  /** Open deals per stage plus a total row (stage = null) via ROLLUP. */
  pipelineByStage(scope: Scope): Promise<StageRow[]> {
    return this.prisma.$queryRaw<StageRow[]>`
      SELECT d.stage::text AS stage, count(*)::int AS count,
             coalesce(sum(d."expectedValue"), 0)::text AS value
      FROM deals d
      WHERE d.stage::text IN ${OPEN_STAGES} AND d."deletedAt" IS NULL
        AND d.currency = ${scope.currency} ${forAgent(Prisma.sql`d."agentId"`, scope)}
      GROUP BY ROLLUP (d.stage)`;
  }
}
