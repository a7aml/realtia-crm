import { Injectable } from '@nestjs/common';
import { CacheService } from '../../common/cache/cache.service.js';
import {
  type DateRange,
  localDateAt,
  type ResolvedPeriod,
  resolvePeriod,
  startOfMonthsAgo,
} from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { toMoney } from '../agents/agents.mapper.js';
import { AgentsService } from '../agents/agents.service.js';
import { AdminDashboardSectionsRepository } from './admin-dashboard-sections.repository.js';
import { fillMonths, monthKeys } from './admin-dashboard.calculations.js';
import { buildKpis } from './admin-dashboard.kpis.js';
import { dashboardErrors } from './admin-dashboard.errors.js';
import {
  toActivity,
  toLeadSource,
  toPipeline,
  toTopAgent,
} from './admin-dashboard.mapper.js';
import type { ReportScope } from '../reporting/report-scope.js';
import { ReportingRepository } from '../reporting/reporting.repository.js';
import type { DashboardQueryDto } from './dto/dashboard-query.dto.js';
import type {
  CommissionsDto,
  DashboardKpisDto,
  LeadSourcesDto,
  PipelineByStageDto,
  RecentActivityDto,
  RevenueTrendDto,
  TopAgentsDto,
} from './dto/dashboard-responses.dto.js';

const CACHE_TTL_SECONDS = 60;
const TREND_MONTHS = 12;
const TOP_AGENTS = 5;
const RECENT_ACTIVITY = 10;
const MAX_CUSTOM_DAYS = 3 * 366;
const COMMISSION_STATUSES = ['PENDING', 'APPROVED', 'PAID'];

interface Context {
  period: ResolvedPeriod;
  scope: ReportScope;
}

/** Admin dashboard (docs/business/admin.md §4). Results cached 60 s per filter set. */
@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly kpiQueries: ReportingRepository,
    private readonly sections: AdminDashboardSectionsRepository,
    private readonly agents: AgentsService,
    private readonly cache: CacheService,
    private readonly config: AppConfigService,
  ) {}

  kpis(query: DashboardQueryDto): Promise<DashboardKpisDto> {
    return this.cached('kpis', query, async ({ period, scope }) => {
      const q = this.kpiQueries;
      const [revenue, previousRevenue, closed, previousClosed] =
        await Promise.all([
          q.revenueByType(period, scope),
          q.revenueByType(period.previous, scope),
          q.closedCounts(period, scope),
          q.closedCounts(period.previous, scope),
        ]);
      const [newClients, previousNewClients, activeAgents, pipeline] =
        await Promise.all([
          q.newClients(period, scope),
          q.newClients(period.previous, scope),
          q.activeAgents(scope),
          q.pipelineByStage(scope),
        ]);
      return buildKpis(
        {
          revenue,
          previousRevenue,
          closed,
          previousClosed,
          newClients,
          previousNewClients,
          activeAgents,
          pipeline,
        },
        period,
        scope.currency,
      );
    });
  }

  pipeline(query: DashboardQueryDto): Promise<PipelineByStageDto> {
    return this.cached('pipeline', query, async ({ scope }) =>
      toPipeline(await this.kpiQueries.pipelineByStage(scope), scope.currency),
    );
  }

  revenueTrend(query: DashboardQueryDto): Promise<RevenueTrendDto> {
    return this.cached('revenue-trend', query, async ({ scope }) => {
      const { timeZone } = this.config.agency;
      const since = startOfMonthsAgo(TREND_MONTHS - 1, new Date(), timeZone);
      const rows = await this.kpiQueries.revenueByMonth(since, timeZone, scope);
      const first = localDateAt(since, timeZone);
      return {
        months: fillMonths(monthKeys(first, TREND_MONTHS), rows).map((row) => ({
          month: row.month,
          value: toMoney(row.value, scope.currency),
          deals: row.count,
        })),
      };
    });
  }

  topAgents(query: DashboardQueryDto): Promise<TopAgentsDto> {
    return this.cached('top-agents', query, async ({ period, scope }) => ({
      agents: (await this.kpiQueries.topAgents(period, scope, TOP_AGENTS)).map(
        (row) => toTopAgent(row, scope.currency),
      ),
    }));
  }

  leadSources(query: DashboardQueryDto): Promise<LeadSourcesDto> {
    return this.cached('lead-sources', query, async ({ period, scope }) => ({
      sources: (await this.kpiQueries.leadSources(period, scope)).map((row) =>
        toLeadSource(row, scope.currency),
      ),
    }));
  }

  commissions(query: DashboardQueryDto): Promise<CommissionsDto> {
    return this.cached('commissions', query, async ({ period, scope }) => {
      const rows = await this.kpiQueries.commissionsByStatus(period, scope);
      return {
        totals: COMMISSION_STATUSES.map((status) => {
          const row = rows.find((candidate) => candidate.status === status);
          return {
            status,
            count: row?.count ?? 0,
            value: toMoney(row?.value ?? '0', scope.currency),
          };
        }),
      };
    });
  }

  /** Not cached: a cheap indexed query, and admins expect their own actions at once. */
  async recentActivity(): Promise<RecentActivityDto> {
    return {
      items: (await this.sections.recentActivity(RECENT_ACTIVITY)).map(
        toActivity,
      ),
    };
  }

  private async cached<T>(
    section: string,
    query: DashboardQueryDto,
    load: (context: Context) => Promise<T>,
  ): Promise<T> {
    const context = await this.context(query);
    const key = [
      'admin-dashboard',
      section,
      query.period,
      query.from ?? '',
      query.to ?? '',
      query.agentId ?? 'all',
    ].join(':');
    return this.cache.getOrLoad(key, CACHE_TTL_SECONDS, () => load(context));
  }

  private async context(query: DashboardQueryDto): Promise<Context> {
    const { currency, timeZone } = this.config.agency;
    const agentProfileId = query.agentId
      ? (await this.agents.find(query.agentId)).profileId
      : null;
    return {
      period: this.period(query, timeZone),
      // The dashboard never filters by deal type.
      scope: { currency, agentProfileId, dealType: null },
    };
  }

  private period(query: DashboardQueryDto, timeZone: string): ResolvedPeriod {
    if (query.period === 'custom' && (!query.from || !query.to)) {
      throw dashboardErrors.invalidPeriod(
        'A custom range needs a start and an end date.',
      );
    }
    let period: ResolvedPeriod;
    try {
      period = resolvePeriod(
        { preset: query.period, from: query.from, to: query.to },
        new Date(),
        timeZone,
      );
    } catch {
      throw dashboardErrors.invalidPeriod(
        'The end date must not be before the start date.',
      );
    }
    if (days(period) > MAX_CUSTOM_DAYS) {
      throw dashboardErrors.invalidPeriod(
        'Choose a range of at most three years.',
      );
    }
    return period;
  }
}

function days(range: DateRange): number {
  return (range.end.getTime() - range.start.getTime()) / 86_400_000;
}
