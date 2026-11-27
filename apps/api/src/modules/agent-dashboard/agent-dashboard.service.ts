import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import {
  localDateAt,
  resolvePeriod,
  startOfMonthsAgo,
  todayRange,
} from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { AccessService } from '../access/access.service.js';
import { AgentFiguresRepository } from './agent-figures.repository.js';
import { AgentListsRepository } from './agent-lists.repository.js';
import type { DashboardOwner } from './agent-dashboard.types.js';
import {
  toActivityItem,
  toDueTask,
  toPipeline,
  toSales,
  toSummary,
  toTodayViewing,
} from './agent-dashboard.mapper.js';
import type { AgentPeriod } from './dto/agent-dashboard-query.dto.js';
import type {
  AgentActivityDto,
  AgentPipelineDto,
  AgentSalesDto,
  AgentSummaryDto,
  DueTasksDto,
  TodayViewingsDto,
} from './dto/agent-dashboard-responses.dto.js';

/** Months shown in the sales chart, this month included (§4). */
const SALES_MONTHS = 6;

/**
 * The signed-in agent's dashboard (docs/business/agent-dashboard.md).
 * Read only; every figure is a database aggregate of the agent's own data.
 */
@Injectable()
export class AgentDashboardService {
  constructor(
    private readonly figures: AgentFiguresRepository,
    private readonly lists: AgentListsRepository,
    private readonly access: AccessService,
    private readonly config: AppConfigService,
  ) {}

  async summary(user: AuthUser, period: AgentPeriod): Promise<AgentSummaryDto> {
    const owner = await this.ownerOf(user);
    const { currency, timeZone } = this.config.agency;
    const now = new Date();
    const resolved = resolvePeriod({ preset: period }, now, timeZone);
    const row = await this.figures.summary({
      ...owner,
      period: resolved,
      previous: resolved.previous,
      today: todayRange(now, timeZone),
      now,
      currency,
    });
    return toSummary(row, resolved, currency);
  }

  async todayViewings(user: AuthUser): Promise<TodayViewingsDto> {
    const owner = await this.ownerOf(user);
    const today = todayRange(new Date(), this.config.agency.timeZone);
    const rows = await this.lists.todayViewings(owner.agentProfileId, today);
    return { items: rows.map(toTodayViewing) };
  }

  async dueTasks(user: AuthUser): Promise<DueTasksDto> {
    const owner = await this.ownerOf(user);
    const now = new Date();
    const today = todayRange(now, this.config.agency.timeZone);
    const rows = await this.lists.dueTasks(owner.userId, today.end);
    return { items: rows.map((row) => toDueTask(row, now)) };
  }

  async pipeline(user: AuthUser): Promise<AgentPipelineDto> {
    const owner = await this.ownerOf(user);
    const { currency } = this.config.agency;
    const [stages, deals] = await Promise.all([
      this.lists.stages(owner.agentProfileId, currency),
      this.lists.topDeals(owner.agentProfileId),
    ]);
    return toPipeline(stages, deals, currency);
  }

  async activity(user: AuthUser): Promise<AgentActivityDto> {
    const owner = await this.ownerOf(user);
    const rows = await this.lists.activities(owner.userId);
    return { items: rows.map(toActivityItem) };
  }

  /** This year's won deals and the last six months (no target: decision). */
  async sales(user: AuthUser): Promise<AgentSalesDto> {
    const owner = await this.ownerOf(user);
    const { currency, timeZone } = this.config.agency;
    const now = new Date();
    const year = resolvePeriod({ preset: 'this-year' }, now, timeZone);
    const since = startOfMonthsAgo(SALES_MONTHS - 1, now, timeZone);
    const [totals, rows, unpaid] = await Promise.all([
      this.figures.wonIn(owner.agentProfileId, year, currency),
      this.figures.wonByMonth(owner.agentProfileId, since, {
        currency,
        timeZone,
      }),
      this.figures.unpaidCommission(owner.agentProfileId, currency),
    ]);
    return toSales(
      { number: localDateAt(now, timeZone).year, totals },
      lastMonths(now, timeZone),
      rows,
      currency,
      unpaid,
    );
  }

  /** Agents only; their profile and user ids scope every query (§1). */
  private async ownerOf(user: AuthUser): Promise<DashboardOwner> {
    const scope = await this.access.scopeFor(user);
    if (scope.kind !== 'agent') throw new ForbiddenException();
    return { agentProfileId: scope.agentProfileId, userId: user.id };
  }
}

/** "YYYY-MM" for the last SALES_MONTHS local months, oldest first. */
function lastMonths(now: Date, timeZone: string): string[] {
  const today = localDateAt(now, timeZone);
  return Array.from({ length: SALES_MONTHS }, (_, index) => {
    const date = new Date(
      Date.UTC(today.year, today.month - SALES_MONTHS + index, 1),
    );
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}
