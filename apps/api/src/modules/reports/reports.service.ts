import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CacheService } from '../../common/cache/cache.service.js';
import { localDateAt } from '../../common/time/agency-period.js';
import { toMoney } from '../agents/agents.mapper.js';
import { averageValue, noShowRate, stuckBefore } from '../reporting/metrics.js';
import { ReportRowsRepository } from '../reporting/report-rows.repository.js';
import { ReportingRepository } from '../reporting/reporting.repository.js';
import type { ReportQueryDto } from './dto/report-query.dto.js';
import {
  type ReportContext,
  ReportContextService,
} from './report-context.service.js';
import {
  type Cell,
  REPORT_TABLES,
  type ReportType,
  type TableColumn,
} from './report-tables.js';
import { reportErrors } from './reports.errors.js';

const CACHE_TTL_SECONDS = 60;
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface ReportTable {
  columns: TableColumn[];
  rows: Record<string, string | number | null>[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ReportResult {
  report: ReportType;
  period: { start: string; end: string };
  summary: Record<string, unknown>;
  charts: Record<string, unknown>;
  table: ReportTable;
}

/** Dates become ISO strings so cached and fresh answers look the same. */
const plain = (cell: Cell): string | number | null =>
  cell instanceof Date ? cell.toISOString() : cell;

/** "YYYY-MM" for every month the range touches, in agency time. */
function monthsIn(start: Date, end: Date, timeZone: string): string[] {
  const first = localDateAt(start, timeZone);
  const last = localDateAt(new Date(end.getTime() - 1), timeZone);
  const count = (last.year - first.year) * 12 + (last.month - first.month) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, index) => {
    const date = new Date(Date.UTC(first.year, first.month - 1 + index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/**
 * The reports (docs/business/reports.md): summary and charts on top, a
 * paged table below. Figures come from the shared ReportingRepository, the
 * same queries the admin dashboard uses (§1).
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly figures: ReportingRepository,
    private readonly rows: ReportRowsRepository,
    private readonly contexts: ReportContextService,
    private readonly cache: CacheService,
  ) {}

  async report(
    user: AuthUser,
    type: ReportType,
    query: ReportQueryDto,
  ): Promise<ReportResult> {
    const context = await this.contexts.resolve(user.id, type, query);
    const spec = REPORT_TABLES[type];
    if (query.sort && !spec.sorts.includes(query.sort)) {
      throw reportErrors.sortInvalid(spec.sorts);
    }
    const key = [
      'report',
      type,
      context.period.start.toISOString(),
      context.period.end.toISOString(),
      context.scope.agentProfileId ?? 'all',
      context.scope.dealType ?? 'all',
      // A new stuck threshold shows at once, not after the cache expires.
      context.stuckDays,
      query.page,
      query.pageSize,
      query.sort ?? '',
      query.order,
    ].join(':');
    return this.cache.getOrLoad(key, CACHE_TTL_SECONDS, () =>
      this.load(type, context, query),
    );
  }

  private async load(
    type: ReportType,
    context: ReportContext,
    query: ReportQueryDto,
  ): Promise<ReportResult> {
    const now = new Date();
    const spec = REPORT_TABLES[type];
    const table = await spec.fetch(
      { rows: this.rows, figures: this.figures },
      context,
      {
        kind: 'page',
        page: query.page,
        pageSize: query.pageSize,
        sort: query.sort ?? spec.sorts[0] ?? '',
        order: query.order,
      },
      now,
    );
    const { summary, charts } = await this.top(type, context, now);
    return {
      report: type,
      period: {
        start: context.period.start.toISOString(),
        end: context.period.end.toISOString(),
      },
      summary,
      charts,
      table: {
        columns: spec.columns,
        rows: table.rows.map((row) =>
          Object.fromEntries(
            Object.entries(row).map(([key, cell]) => [key, plain(cell)]),
          ),
        ),
        total: table.total,
        page: query.page,
        pageSize: query.pageSize,
      },
    };
  }

  /** Each report's summary figures and chart series (reports.md §3). */
  private async top(
    type: ReportType,
    { period, scope, timeZone, stuckDays }: ReportContext,
    now: Date,
  ): Promise<{
    summary: Record<string, unknown>;
    charts: Record<string, unknown>;
  }> {
    const money = (value: string) => toMoney(value, scope.currency);
    switch (type) {
      case 'sales': {
        const [byType, monthly, closed] = await Promise.all([
          this.figures.revenueByType(period, scope),
          this.figures.revenueByMonthAndType(period, timeZone, scope),
          this.figures.closedCounts(period, scope),
        ]);
        const of = (dealType: 'SALE' | 'RENT' | null) =>
          byType.find((row) => row.dealType === dealType) ?? {
            value: '0',
            count: 0,
          };
        const total = of(null);
        const average = averageValue(total.value, total.count);
        return {
          summary: {
            // Every won deal counts; revenue is in the agency currency only.
            wonDeals: closed.won,
            revenue: money(total.value),
            averageValue: average === null ? null : money(average),
            sale: { count: of('SALE').count, value: money(of('SALE').value) },
            rent: { count: of('RENT').count, value: money(of('RENT').value) },
          },
          charts: {
            monthly: monthsIn(period.start, period.end, timeZone).map(
              (month) => {
                const sale = monthly.find(
                  (r) => r.month === month && r.dealType === 'SALE',
                );
                const rent = monthly.find(
                  (r) => r.month === month && r.dealType === 'RENT',
                );
                return {
                  month,
                  sale: Number(sale?.value ?? 0),
                  rent: Number(rent?.value ?? 0),
                  deals: (sale?.count ?? 0) + (rent?.count ?? 0),
                };
              },
            ),
          },
        };
      }
      case 'pipeline': {
        const [stages, stuck, lost] = await Promise.all([
          this.figures.pipelineByStage(scope),
          this.figures.stuck(stuckBefore(now, stuckDays), scope),
          this.figures.lostByReason(period, scope),
        ]);
        const total = stages.find((row) => row.stage === null);
        return {
          summary: {
            openDeals: total?.count ?? 0,
            openValue: money(total?.value ?? '0'),
            stuckDeals: stuck.count,
            stuckValue: money(stuck.value),
            stuckThresholdDays: stuckDays,
            lostDeals: lost.reduce((sum, row) => sum + row.count, 0),
          },
          charts: {
            stages: ['NEW', 'VIEWING', 'OFFER', 'NEGOTIATION', 'CONTRACT'].map(
              (stage) => {
                const row = stages.find(
                  (candidate) => candidate.stage === stage,
                );
                return {
                  stage,
                  count: row?.count ?? 0,
                  value: Number(row?.value ?? 0),
                };
              },
            ),
            lostByReason: lost,
          },
        };
      }
      case 'viewings': {
        const [summary, weekdays, hours] = await Promise.all([
          this.figures.viewingSummary(period, scope),
          this.figures.viewingsBy('weekday', period, timeZone, scope),
          this.figures.viewingsBy('hour', period, timeZone, scope),
        ]);
        return {
          summary: {
            ...summary,
            noShowRate: noShowRate(summary.noShow, summary.completed),
          },
          charts: {
            byWeekday: DAY_NAMES.map((day, index) => ({
              day,
              count:
                weekdays.find((row) => row.bucket === index + 1)?.count ?? 0,
            })),
            byHour: Array.from({ length: 24 }, (_, hour) => ({
              hour,
              count: hours.find((row) => row.bucket === hour)?.count ?? 0,
            })),
          },
        };
      }
      case 'listings': {
        const summary = await this.figures.listingSummary(period, now, scope);
        return { summary: { ...summary }, charts: {} };
      }
      case 'commissions': {
        const [byStatus, paid] = await Promise.all([
          this.figures.commissionsByStatus(period, scope),
          this.figures.commissionsPaidIn(period, scope),
        ]);
        const of = (status: string) => {
          const row = byStatus.find((candidate) => candidate.status === status);
          return { count: row?.count ?? 0, amount: money(row?.value ?? '0') };
        };
        return {
          summary: {
            pending: of('PENDING'),
            approved: of('APPROVED'),
            paid: of('PAID'),
            cancelled: of('CANCELLED'),
            paidInPeriod: { count: paid.count, amount: money(paid.value) },
          },
          charts: {},
        };
      }
      case 'agents':
      case 'lead-sources':
        // Their charts are drawn from the table rows (one row per agent/source).
        return { summary: {}, charts: {} };
    }
  }
}
