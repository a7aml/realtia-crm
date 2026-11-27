import type { Money } from "@/lib/format";
import type { DealStage, ViewingStatus } from "@/lib/status-colors";

/**
 * What the dashboard components show. The API's raw figures
 * (apps/api/src/modules/agent-dashboard/dto) are turned into these shapes in
 * ./api/dashboard-adapters.ts.
 */
export type DashboardPeriod = "this-week" | "this-month" | "this-quarter";

export type ChangeDirection = "up" | "down" | "flat";

export type KpiValue =
  | { kind: "money"; money: Money }
  | { kind: "count"; count: number; unit: string };

export interface Kpi {
  id: "active-deals" | "viewings" | "new-leads" | "deals-won";
  label: string;
  value: KpiValue;
  detail: string;
  /** Null for snapshots (active deals have no earlier value to compare). */
  change: { direction: ChangeDirection; text: string } | null;
}

export interface DashboardSummary {
  todayViewings: number;
  todayTasks: number;
  kpis: Kpi[];
}

export interface TodayViewing {
  id: string;
  startsAt: string;
  propertyId: string;
  propertyTitle: string;
  district: string | null;
  status: ViewingStatus;
  clientId: string;
  clientName: string;
  /** At most 80 characters. */
  clientNote: string | null;
  bedrooms: number | null;
  sizeSqm: number | null;
  price: Money;
}

export interface DueTask {
  id: string;
  title: string;
  dueAt: string | null;
  /** The name of the linked record, or "". */
  relatedTo: string;
  category: string;
  isUrgent: boolean;
  isDone: boolean;
}

export interface PipelineDeal {
  id: string;
  propertyTitle: string;
  clientName: string;
  value: Money | null;
  /** The earliest open task of the deal. */
  nextStep: string | null;
}

export interface PipelineStage {
  stage: Exclude<DealStage, "WON" | "LOST">;
  count: number;
  total: Money;
  deals: PipelineDeal[];
}

export interface PipelinePreview {
  activeDeals: number;
  totalValue: Money;
  stages: PipelineStage[];
}

export type ActivityKind =
  "CALL" | "EMAIL" | "MEETING" | "NOTE" | "MESSAGE" | "WHATSAPP" | "SMS";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  record: string | null;
  description: string | null;
  occurredAt: string;
}

/** Sales this calendar year; there is no target (agent-dashboard.md §4). */
export interface SalesSummary {
  year: number;
  closed: Money;
  dealsWon: number;
  /** Last six months, oldest first; volume in millions of the currency. */
  monthly: { month: string; volume: number }[];
  /** Commission earned but not paid yet (pending + approved). */
  unpaidCommission: { count: number; value: Money };
}
