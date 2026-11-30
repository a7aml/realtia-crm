import type { RowWindow } from '../reporting/report-rows.repository.js';
import { ReportRowsRepository } from '../reporting/report-rows.repository.js';
import { ReportingRepository } from '../reporting/reporting.repository.js';
import {
  leadConversion,
  needsAttention,
  stuckBefore,
  viewingConversion,
  winRate,
} from '../reporting/metrics.js';
import type { ReportContext } from './report-context.service.js';

/** Every report with a table (and a CSV export). */
export const REPORT_TYPES = [
  'sales',
  'pipeline',
  'agents',
  'lead-sources',
  'listings',
  'viewings',
  'commissions',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** A table cell for the CSV: money is a plain number, dates are instants. */
export type Cell = string | number | Date | null;

export interface TableRows {
  /** Rows as column → value, already in the agency currency's numbers. */
  rows: Record<string, Cell>[];
  /** -1 for a cursor batch. */
  total: number;
  /** The last row's id, for the next cursor batch (null at the end). */
  lastId: string | null;
}

export interface TableColumn {
  key: string;
  header: string;
  kind?: 'money' | 'date' | 'rate';
}

export interface TableSpec {
  /** Sort keys the screen may ask for (empty: the whole table at once). */
  sorts: string[];
  columns: TableColumn[];
  fetch(
    deps: { rows: ReportRowsRepository; figures: ReportingRepository },
    context: ReportContext,
    window: RowWindow,
    now: Date,
  ): Promise<TableRows>;
}

const paged = <T extends { id: string }>(
  result: { rows: T[]; total: number },
  map: (row: T) => Record<string, Cell>,
): TableRows => ({
  rows: result.rows.map(map),
  total: result.total,
  lastId: result.rows.at(-1)?.id ?? null,
});

/** Aggregate tables are small: all rows in the first batch, then none. */
const whole = (window: RowWindow, rows: Record<string, Cell>[]): TableRows =>
  window.kind === 'cursor' && window.after
    ? { rows: [], total: -1, lastId: null }
    : { rows, total: rows.length, lastId: rows.length ? 'end' : null };

const MONEY = 'money' as const;

/** The table of each report (reports.md §3), shared by screens and CSV. */
export const REPORT_TABLES: Record<ReportType, TableSpec> = {
  sales: {
    sorts: ['closedAt', 'value'],
    columns: [
      { key: 'closedAt', header: 'Won on', kind: 'date' },
      { key: 'propertyTitle', header: 'Listing' },
      { key: 'clientName', header: 'Client' },
      { key: 'agentName', header: 'Agent' },
      { key: 'dealType', header: 'Type' },
      { key: 'finalValue', header: 'Final value', kind: MONEY },
      { key: 'currency', header: 'Currency' },
    ],
    fetch: async ({ rows }, { period, scope }, window) =>
      paged(await rows.wonDeals(period, scope, window), (row) => ({ ...row })),
  },
  pipeline: {
    sorts: ['daysInStage', 'value'],
    columns: [
      { key: 'propertyTitle', header: 'Listing' },
      { key: 'clientName', header: 'Client' },
      { key: 'agentName', header: 'Agent' },
      { key: 'stage', header: 'Stage' },
      { key: 'daysInStage', header: 'Days in stage' },
      { key: 'stageChangedAt', header: 'Stage changed', kind: 'date' },
      { key: 'expectedValue', header: 'Expected value', kind: MONEY },
      { key: 'currency', header: 'Currency' },
    ],
    fetch: async ({ rows }, { scope, stuckDays }, window, now) =>
      paged(
        await rows.stuckDeals(stuckBefore(now, stuckDays), now, scope, window),
        (row) => ({ ...row }),
      ),
  },
  agents: {
    sorts: [],
    columns: [
      { key: 'agentName', header: 'Agent' },
      { key: 'won', header: 'Deals won' },
      { key: 'revenue', header: 'Revenue', kind: MONEY },
      { key: 'winRate', header: 'Win rate', kind: 'rate' },
      { key: 'avgDaysToClose', header: 'Average days to close' },
      { key: 'viewingsCompleted', header: 'Viewings completed' },
      { key: 'viewingConversion', header: 'Viewing to deal', kind: 'rate' },
      { key: 'commissionEarned', header: 'Commission earned', kind: MONEY },
      { key: 'currency', header: 'Currency' },
    ],
    fetch: async ({ figures }, { period, scope }, window) =>
      whole(
        window,
        (await figures.agentPerformance(period, scope)).map((row) => ({
          id: row.id,
          agentName: `${row.firstName} ${row.lastName}`,
          won: row.won,
          lost: row.lost,
          revenue: row.revenue,
          winRate: winRate(row.won, row.lost),
          avgDaysToClose: row.avgDaysToClose,
          viewingsCompleted: row.viewingsCompleted,
          viewingConversion: viewingConversion(
            row.viewedPairsWithDeal,
            row.viewedPairs,
          ),
          commissionEarned: row.commissionEarned,
          currency: scope.currency,
        })),
      ),
  },
  'lead-sources': {
    sorts: [],
    columns: [
      { key: 'name', header: 'Lead source' },
      { key: 'newClients', header: 'New clients' },
      { key: 'wonDeals', header: 'Deals won' },
      { key: 'conversionRate', header: 'Conversion', kind: 'rate' },
      { key: 'revenue', header: 'Revenue', kind: MONEY },
      { key: 'currency', header: 'Currency' },
    ],
    fetch: async ({ figures }, { period, scope }, window) =>
      whole(
        window,
        (await figures.leadSources(period, scope)).map((row) => ({
          id: row.id ?? 'none',
          name: row.name ?? 'Not recorded',
          newClients: row.clients,
          wonDeals: row.wonDeals,
          conversionRate: leadConversion(row.wonDeals, row.clients),
          revenue: row.wonValue,
          currency: scope.currency,
        })),
      ),
  },
  listings: {
    sorts: ['daysOnMarket', 'viewings', 'offers', 'title'],
    columns: [
      { key: 'title', header: 'Listing' },
      { key: 'agentName', header: 'Agent' },
      { key: 'listingType', header: 'Type' },
      { key: 'status', header: 'Status' },
      { key: 'publishedAt', header: 'Published', kind: 'date' },
      { key: 'daysOnMarket', header: 'Days on market' },
      { key: 'viewings', header: 'Viewings' },
      { key: 'offers', header: 'Offers' },
      { key: 'needsAttention', header: '5+ viewings, no offer' },
      { key: 'price', header: 'Price', kind: MONEY },
      { key: 'currency', header: 'Currency' },
    ],
    fetch: async ({ rows }, { period, scope }, window, now) =>
      paged(await rows.listings(period, now, scope, window), (row) => ({
        ...row,
        needsAttention: needsAttention(row.viewings, row.offers) ? 'yes' : 'no',
      })),
  },
  viewings: {
    sorts: ['scheduledAt', 'rating'],
    columns: [
      { key: 'scheduledAt', header: 'Scheduled', kind: 'date' },
      { key: 'propertyTitle', header: 'Listing' },
      { key: 'clientName', header: 'Client' },
      { key: 'agentName', header: 'Agent' },
      { key: 'status', header: 'Status' },
      { key: 'rating', header: 'Rating' },
    ],
    fetch: async ({ rows }, { period, scope }, window) =>
      paged(await rows.viewings(period, scope, window), (row) => ({ ...row })),
  },
  commissions: {
    sorts: [],
    columns: [
      { key: 'agentName', header: 'Agent' },
      { key: 'pending', header: 'Pending', kind: MONEY },
      { key: 'approved', header: 'Approved', kind: MONEY },
      { key: 'paid', header: 'Paid', kind: MONEY },
      { key: 'cancelled', header: 'Cancelled', kind: MONEY },
      { key: 'count', header: 'Commissions' },
      { key: 'currency', header: 'Currency' },
    ],
    fetch: async ({ figures }, { period, scope }, window) => {
      const rows = await figures.commissionsByAgent(period, scope);
      const byAgent = new Map<string, Record<string, Cell>>();
      for (const row of rows) {
        const entry = byAgent.get(row.id) ?? {
          id: row.id,
          agentName: `${row.firstName} ${row.lastName}`,
          pending: '0',
          approved: '0',
          paid: '0',
          cancelled: '0',
          count: 0,
          currency: scope.currency,
        };
        entry[row.status.toLowerCase()] = row.value;
        entry.count = Number(entry.count) + row.count;
        byAgent.set(row.id, entry);
      }
      return whole(window, [...byAgent.values()]);
    },
  },
};
