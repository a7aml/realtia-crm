import type { ResolvedPeriod } from '../../common/time/agency-period.js';
import { toMoney } from '../agents/agents.mapper.js';
import {
  percentChange,
  pointsChange,
  winRate,
} from './admin-dashboard.calculations.js';
import { revenueParts, toPipeline } from './admin-dashboard.mapper.js';
import type {
  RevenueRow,
  StageRow,
} from '../reporting/reporting.repository.js';
import type { DashboardKpisDto } from './dto/dashboard-responses.dto.js';

/** Database aggregates for one KPI request (current and previous period). */
export interface KpiFigures {
  revenue: RevenueRow[];
  previousRevenue: RevenueRow[];
  closed: { won: number; lost: number };
  previousClosed: { won: number; lost: number };
  newClients: number;
  previousNewClients: number;
  activeAgents: number;
  pipeline: StageRow[];
}

/**
 * Pipeline value and active agents describe "now" (open deals, current
 * accounts), so they have no previous-period comparison.
 */
export function buildKpis(
  figures: KpiFigures,
  period: ResolvedPeriod,
  currency: string,
): DashboardKpisDto {
  const money = (amount: string) => toMoney(amount, currency);
  const revenue = revenueParts(figures.revenue);
  const previousTotal = revenueParts(figures.previousRevenue).total;
  const rate = winRate(figures.closed.won, figures.closed.lost);
  const previousRate = winRate(
    figures.previousClosed.won,
    figures.previousClosed.lost,
  );
  const pipeline = toPipeline(figures.pipeline, currency);
  return {
    period: {
      start: period.start.toISOString(),
      end: period.end.toISOString(),
      previousStart: period.previous.start.toISOString(),
      previousEnd: period.previous.end.toISOString(),
    },
    revenue: {
      total: money(revenue.total),
      sale: money(revenue.sale),
      rent: money(revenue.rent),
      previousTotal: money(previousTotal),
      changePercent: percentChange(revenue.total, previousTotal),
    },
    pipeline: { value: pipeline.totalValue, count: pipeline.totalCount },
    winRate: {
      rate,
      ...figures.closed,
      previousRate,
      changePoints: pointsChange(rate, previousRate),
    },
    activeAgents: { count: figures.activeAgents },
    newClients: {
      count: figures.newClients,
      previousCount: figures.previousNewClients,
      changePercent: percentChange(
        String(figures.newClients),
        String(figures.previousNewClients),
      ),
    },
  };
}
