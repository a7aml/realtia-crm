import type { Money } from "@/lib/format";
import type { ViewingStatus } from "@/lib/status-colors";
import type { ActivityKind, PipelinePreview } from "../types";

// The API's agent dashboard responses (apps/api/src/modules/agent-dashboard/dto).

interface CountChange {
  count: number;
  previousCount: number;
  changePercent: number | null;
}

export interface AgentSummary {
  period: { start: string; end: string };
  todayViewings: number;
  todayTasks: number;
  activeDeals: { count: number; value: Money };
  viewings: CountChange & { upcoming: number };
  newLeads: CountChange;
  dealsWon: {
    count: number;
    value: Money;
    previousCount: number;
    previousValue: Money;
    changePercent: number | null;
  };
}

interface Ref {
  id: string;
  name: string;
}

interface LinkedRecord extends Ref {
  type: "Deal" | "Client" | "Property" | "Owner";
}

export interface TodayViewingsResponse {
  items: {
    id: string;
    scheduledAt: string;
    endsAt: string;
    status: ViewingStatus;
    property: Ref & {
      district: string | null;
      bedrooms: number | null;
      sizeSqm: string | null;
      price: Money;
    };
    client: Ref;
    clientNote: string | null;
  }[];
}

export interface DueTasksResponse {
  items: {
    id: string;
    title: string;
    dueAt: string | null;
    priority: "LOW" | "MEDIUM" | "HIGH";
    category: string;
    relatedTo: LinkedRecord | null;
    isUrgent: boolean;
    isOverdue: boolean;
  }[];
}

/** Same shape as the component's pipeline. */
export type AgentPipeline = PipelinePreview;

export interface AgentActivity {
  items: {
    id: string;
    type: ActivityKind;
    subject: string | null;
    body: string | null;
    occurredAt: string;
    record: LinkedRecord | null;
  }[];
}

export interface AgentSales {
  year: number;
  yearCount: number;
  yearValue: Money;
  monthly: { month: string; count: number; value: Money }[];
  /** Pending + approved commissions (commissions.md decisions). */
  unpaidCommission: { count: number; value: Money };
}
