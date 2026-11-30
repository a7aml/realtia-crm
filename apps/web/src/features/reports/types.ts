import type { Money } from "@/lib/format";
import type { PeriodPreset } from "@/features/admin-dashboard/types";

// Mirrors the API's report contract
// (apps/api/src/modules/reports/reports.service.ts, report-tables.ts).
export type ReportType =
  | "sales"
  | "pipeline"
  | "agents"
  | "lead-sources"
  | "listings"
  | "viewings"
  | "commissions";

export type DealTypeFilter = "all" | "SALE" | "RENT";

export interface ReportFilters {
  period: PeriodPreset;
  /** Custom range, agency dates (YYYY-MM-DD), end inclusive. */
  from: string;
  to: string;
  /** Agent user id, or "all". Admins only. */
  agentId: string;
  dealType: DealTypeFilter;
}

export type SortOrder = "asc" | "desc";

export interface TableWindow {
  page: number;
  pageSize: number;
  /** "" for the report's default order. */
  sort: string;
  order: SortOrder;
}

export type CellValue = string | number | null;

export interface ReportColumn {
  key: string;
  header: string;
  kind?: "money" | "date" | "rate";
}

export interface ReportResult<
  S = Record<string, unknown>,
  C = Record<string, unknown>,
> {
  report: ReportType;
  period: { start: string; end: string };
  summary: S;
  charts: C;
  table: {
    columns: ReportColumn[];
    rows: Record<string, CellValue>[];
    total: number;
    page: number;
    pageSize: number;
  };
}

export interface CountAndMoney {
  count: number;
  amount: Money;
}

export interface SalesSummary {
  wonDeals: number;
  revenue: Money;
  averageValue: Money | null;
  sale: { count: number; value: Money };
  rent: { count: number; value: Money };
}
export interface SalesCharts {
  monthly: { month: string; sale: number; rent: number; deals: number }[];
}

export interface PipelineSummary {
  openDeals: number;
  openValue: Money;
  stuckDeals: number;
  stuckValue: Money;
  stuckThresholdDays: number;
  lostDeals: number;
}
export interface PipelineCharts {
  stages: { stage: string; count: number; value: number }[];
  lostByReason: { reason: string; count: number }[];
}

export interface ViewingsSummary {
  total: number;
  completed: number;
  cancelled: number;
  noShow: number;
  requested: number;
  confirmed: number;
  averageRating: number | null;
  noShowRate: number | null;
}
export interface ViewingsCharts {
  byWeekday: { day: string; count: number }[];
  byHour: { hour: number; count: number }[];
}

export interface ListingsSummary {
  listings: number;
  averageDaysOnMarket: number | null;
  flagged: number;
}

export interface CommissionsSummary {
  pending: CountAndMoney;
  approved: CountAndMoney;
  paid: CountAndMoney;
  cancelled: CountAndMoney;
  paidInPeriod: CountAndMoney;
}

export type ExportStatus =
  "QUEUED" | "RUNNING" | "READY" | "FAILED" | "EXPIRED";

export interface ExportItem {
  id: string;
  reportType: ReportType;
  filters: Partial<
    Record<
      | "period"
      | "from"
      | "to"
      | "agentId"
      | "dealType"
      | "actorId"
      | "entityType"
      | "action"
      | "entityId",
      string
    >
  >;
  status: ExportStatus;
  rowCount: number | null;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
  expiresAt: string | null;
}
