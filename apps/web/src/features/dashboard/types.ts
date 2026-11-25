import type { Money } from "@/lib/format";
import type { DealStage, ViewingStatus } from "@/lib/status-colors";

/**
 * Dashboard data shapes. Served by mock functions in ./api for now; the real
 * API must return the same shapes (money as decimal strings, dates as ISO).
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
  change: { direction: ChangeDirection; text: string };
}

export interface DashboardSummary {
  todayViewings: number;
  todayTasks: number;
  kpis: Kpi[];
}

export interface TodayViewing {
  id: string;
  startsAt: string;
  district: string;
  propertyTitle: string;
  status: ViewingStatus;
  clientName: string;
  clientNote: string;
  bedrooms: number;
  sizeSqm: number;
  price: Money;
}

export interface DueTask {
  id: string;
  title: string;
  dueAt: string;
  relatedTo: string;
  category: string;
  isUrgent: boolean;
  isDone: boolean;
}

export interface PipelineDeal {
  id: string;
  propertyTitle: string;
  clientName: string;
  value: Money;
  nextStep: string;
}

export interface PipelineStage {
  stage: Exclude<DealStage, "LOST">;
  count: number;
  total: Money;
  deals: PipelineDeal[];
}

export interface PipelinePreview {
  activeDeals: number;
  totalValue: Money;
  stages: PipelineStage[];
}

export type ActivityKind = "call" | "offer" | "viewing" | "document";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  record: string;
  description: string;
  occurredAt: string;
}

export interface SalesTarget {
  label: string;
  closed: Money;
  target: Money;
  monthly: { month: string; volume: number }[];
}
