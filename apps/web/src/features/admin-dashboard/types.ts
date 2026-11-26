import type { Money } from "@/lib/format";
import type { CommissionStatus, DealStage } from "@/lib/status-colors";

// Mirrors the API's dashboard contract
// (apps/api/src/modules/admin-dashboard/dto/dashboard-responses.dto.ts).
export type PeriodPreset =
  "this-month" | "last-month" | "this-quarter" | "this-year" | "custom";

export interface DashboardFilters {
  period: PeriodPreset;
  /** Custom range, agency dates (YYYY-MM-DD), end inclusive. */
  from: string;
  to: string;
  /** Agent user id, or "all". */
  agentId: string;
}

export interface DashboardKpis {
  period: {
    start: string;
    end: string;
    previousStart: string;
    previousEnd: string;
  };
  revenue: {
    total: Money;
    sale: Money;
    rent: Money;
    previousTotal: Money;
    changePercent: number | null;
  };
  pipeline: { value: Money; count: number };
  winRate: {
    rate: number | null;
    won: number;
    lost: number;
    previousRate: number | null;
    changePoints: number | null;
  };
  activeAgents: { count: number };
  newClients: {
    count: number;
    previousCount: number;
    changePercent: number | null;
  };
}

export interface PipelineByStage {
  stages: { stage: DealStage; count: number; value: Money }[];
  totalCount: number;
  totalValue: Money;
}

export interface RevenueTrend {
  months: { month: string; value: Money; deals: number }[];
}

export interface TopAgents {
  agents: {
    id: string;
    name: string;
    dealsWon: number;
    value: Money;
    winRate: number | null;
  }[];
}

export interface LeadSources {
  sources: {
    id: string | null;
    name: string;
    clients: number;
    wonDeals: number;
    wonValue: Money;
  }[];
}

export interface Commissions {
  totals: { status: CommissionStatus; count: number; value: Money }[];
}

export interface RecentActivity {
  items: {
    id: string;
    action: string;
    actorName: string | null;
    entityType: string;
    entityId: string;
    entityName: string | null;
    occurredAt: string;
  }[];
}
