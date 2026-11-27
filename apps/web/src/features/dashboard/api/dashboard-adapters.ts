import { formatCount, formatMoney, type Money } from "@/lib/format";
import type {
  ActivityItem,
  ChangeDirection,
  DashboardPeriod,
  DashboardSummary,
  DueTask,
  Kpi,
  PipelinePreview,
  SalesSummary,
  TodayViewing,
} from "../types";
import type {
  AgentActivity,
  AgentPipeline,
  AgentSales,
  AgentSummary,
  DueTasksResponse,
  TodayViewingsResponse,
} from "./dashboard-contract";

const PERIOD_WORDS: Record<
  DashboardPeriod,
  { current: string; previous: string }
> = {
  "this-week": { current: "this week", previous: "last week" },
  "this-month": { current: "this month", previous: "last month" },
  "this-quarter": { current: "this quarter", previous: "last quarter" },
};

const ACTIVITY_LABELS: Record<ActivityItem["kind"], string> = {
  CALL: "Call",
  EMAIL: "Email",
  MEETING: "Meeting",
  NOTE: "Note",
  MESSAGE: "Message",
  WHATSAPP: "WhatsApp",
  SMS: "SMS",
};

const monthName = new Intl.DateTimeFormat("en-SG", {
  month: "short",
  timeZone: "UTC",
});
const MILLION = 1_000_000;

const direction = (delta: number): ChangeDirection =>
  delta > 0 ? "up" : delta < 0 ? "down" : "flat";
const signed = (delta: number, text: string) =>
  `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${text}`;

/** "+3 vs last week": the difference, which is clearer than a % on small counts. */
function countChange(count: number, previous: number, against: string) {
  const delta = count - previous;
  return {
    direction: direction(delta),
    text: `${signed(delta, formatCount(Math.abs(delta)))} vs ${against}`,
  };
}

/** "+S$1.1M vs last month" (display only: the totals come from the API). */
function moneyChange(value: Money, previous: Money, against: string) {
  const delta = Number(value.amount) - Number(previous.amount);
  const amount = formatMoney(
    { amount: String(Math.abs(delta)), currency: value.currency },
    { compact: true },
  );
  return {
    direction: direction(delta),
    text: `${signed(delta, amount)} vs ${against}`,
  };
}

export function toSummary(
  summary: AgentSummary,
  period: DashboardPeriod,
): DashboardSummary {
  const words = PERIOD_WORDS[period];
  const { activeDeals, viewings, newLeads, dealsWon } = summary;
  const kpis: Kpi[] = [
    {
      id: "active-deals",
      label: "Active deals",
      value: { kind: "money", money: activeDeals.value },
      detail: `${formatCount(activeDeals.count)} open right now`,
      change: null,
    },
    {
      id: "viewings",
      label: `Viewings ${words.current}`,
      value: { kind: "count", count: viewings.count, unit: "completed" },
      detail: `${formatCount(viewings.upcoming)} still to come`,
      change: countChange(
        viewings.count,
        viewings.previousCount,
        words.previous,
      ),
    },
    {
      id: "new-leads",
      label: "New leads",
      value: { kind: "count", count: newLeads.count, unit: "leads" },
      detail: `Clients added ${words.current}`,
      change: countChange(
        newLeads.count,
        newLeads.previousCount,
        words.previous,
      ),
    },
    {
      id: "deals-won",
      label: `Deals won ${words.current}`,
      value: { kind: "money", money: dealsWon.value },
      detail: `${formatCount(dealsWon.count)} closed ${dealsWon.count === 1 ? "deal" : "deals"}`,
      change: moneyChange(
        dealsWon.value,
        dealsWon.previousValue,
        words.previous,
      ),
    },
  ];
  return {
    todayViewings: summary.todayViewings,
    todayTasks: summary.todayTasks,
    kpis,
  };
}

export function toTodayViewings(
  response: TodayViewingsResponse,
): TodayViewing[] {
  return response.items.map((item) => ({
    id: item.id,
    startsAt: item.scheduledAt,
    propertyId: item.property.id,
    propertyTitle: item.property.name,
    district: item.property.district,
    status: item.status,
    clientId: item.client.id,
    clientName: item.client.name,
    clientNote: item.clientNote,
    bedrooms: item.property.bedrooms,
    sizeSqm:
      item.property.sizeSqm === null ? null : Number(item.property.sizeSqm),
    price: item.property.price,
  }));
}

export function toDueTasks(response: DueTasksResponse): DueTask[] {
  return response.items.map((item) => ({
    id: item.id,
    title: item.title,
    dueAt: item.dueAt,
    relatedTo: item.relatedTo?.name ?? "",
    category: item.category,
    isUrgent: item.isUrgent,
    isDone: false,
  }));
}

export function toPipeline(pipeline: AgentPipeline): PipelinePreview {
  return pipeline;
}

export function toActivity(response: AgentActivity): ActivityItem[] {
  return response.items.map((item) => ({
    id: item.id,
    kind: item.type,
    title: item.subject ?? ACTIVITY_LABELS[item.type],
    record: item.record?.name ?? null,
    description: item.body,
    occurredAt: item.occurredAt,
  }));
}

export function toSales(sales: AgentSales): SalesSummary {
  return {
    year: sales.year,
    closed: sales.yearValue,
    dealsWon: sales.yearCount,
    unpaidCommission: sales.unpaidCommission,
    monthly: sales.monthly.map((month) => ({
      month: monthName.format(new Date(`${month.month}-01T00:00:00Z`)),
      volume: Math.round((Number(month.value.amount) / MILLION) * 100) / 100,
    })),
  };
}
