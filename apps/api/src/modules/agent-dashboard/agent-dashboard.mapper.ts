import {
  DealStage,
  Prisma,
  TaskPriority,
} from '../../generated/prisma/client.js';
import type { MoneyDto } from '../../common/dto/money.dto.js';
import { percentChange } from '../../common/utils/percent-change.js';
import type {
  AgentPipelineDto,
  AgentSalesDto,
  AgentSummaryDto,
  DueTaskDto,
  TodayViewingDto,
} from './dto/agent-dashboard-responses.dto.js';
import type {
  ActivityRow,
  DueTaskRow,
  LinkedRecordRow,
  MonthRow,
  StageRow,
  SummaryRow,
  TodayViewingRow,
  TopDealRow,
  YearRow,
} from './agent-dashboard.types.js';
import type { DateRange } from '../../common/time/agency-period.js';

const NOTE_LENGTH = 80;
const BODY_LENGTH = 200;
const MINUTE_MS = 60_000;

/** Open stages in pipeline order (agent-dashboard.md §4). */
const PIPELINE_STAGES: DealStage[] = [
  DealStage.NEW,
  DealStage.VIEWING,
  DealStage.OFFER,
  DealStage.NEGOTIATION,
  DealStage.CONTRACT,
];

const money = (amount: string, currency: string): MoneyDto => ({
  amount,
  currency,
});

/** Cut to `length` characters with an ellipsis when longer. */
export function shorten(text: string | null, length: number): string | null {
  if (!text) return null;
  return text.length > length
    ? `${text.slice(0, length - 1).trimEnd()}…`
    : text;
}

const countChange = (count: number, previousCount: number) => ({
  count,
  previousCount,
  changePercent: percentChange(String(count), String(previousCount)),
});

export function toSummary(
  row: SummaryRow,
  period: DateRange,
  currency: string,
): AgentSummaryDto {
  return {
    period: {
      start: period.start.toISOString(),
      end: period.end.toISOString(),
    },
    todayViewings: row.todayViewings,
    todayTasks: row.todayTasks,
    activeDeals: {
      count: row.openDeals,
      value: money(row.openValue, currency),
    },
    viewings: {
      ...countChange(row.viewingsCompleted, row.viewingsCompletedBefore),
      upcoming: row.viewingsUpcoming,
    },
    newLeads: countChange(row.newLeads, row.newLeadsBefore),
    dealsWon: {
      count: row.wonCount,
      value: money(row.wonValue, currency),
      previousCount: row.wonCountBefore,
      previousValue: money(row.wonValueBefore, currency),
      changePercent: percentChange(row.wonValue, row.wonValueBefore),
    },
  };
}

export function toTodayViewing(row: TodayViewingRow): TodayViewingDto {
  const end = row.scheduledAt.getTime() + row.durationMinutes * MINUTE_MS;
  return {
    id: row.id,
    scheduledAt: row.scheduledAt.toISOString(),
    endsAt: new Date(end).toISOString(),
    status: row.status,
    property: {
      id: row.propertyId,
      name: row.propertyTitle,
      district: row.district,
      bedrooms: row.bedrooms,
      sizeSqm: row.sizeSqm,
      price: money(row.price, row.currency),
    },
    client: {
      id: row.clientId,
      name: `${row.clientFirstName} ${row.clientLastName}`,
    },
    clientNote: shorten(row.clientNotes, NOTE_LENGTH),
  };
}

function toLinked(row: LinkedRecordRow) {
  if (!row.recordType || !row.recordId) return null;
  return { type: row.recordType, id: row.recordId, name: row.recordName ?? '' };
}

/** Urgent: HIGH priority or overdue (decision 2026-11-26). */
export function toDueTask(row: DueTaskRow, now: Date): DueTaskDto {
  const isOverdue = row.dueAt !== null && row.dueAt.getTime() < now.getTime();
  return {
    id: row.id,
    title: row.title,
    dueAt: row.dueAt?.toISOString() ?? null,
    priority: row.priority,
    category: row.recordType ?? 'General',
    relatedTo: toLinked(row),
    isUrgent: row.priority === TaskPriority.HIGH || isOverdue,
    isOverdue,
  };
}

export function toPipeline(
  stages: StageRow[],
  deals: TopDealRow[],
  currency: string,
): AgentPipelineDto {
  const byStage = new Map(stages.map((row) => [row.stage, row]));
  const items = PIPELINE_STAGES.map((stage) => ({
    stage,
    count: byStage.get(stage)?.count ?? 0,
    total: money(byStage.get(stage)?.total ?? '0.00', currency),
    deals: deals
      .filter((deal) => deal.stage === stage)
      .map((deal) => ({
        id: deal.id,
        propertyTitle: deal.propertyTitle,
        clientName: `${deal.clientFirstName} ${deal.clientLastName}`,
        value: deal.value === null ? null : money(deal.value, deal.currency),
        nextStep: deal.nextStep,
      })),
  }));
  // Exact decimal addition of the stage totals (never floats for money).
  const totalValue = stages
    .reduce((sum, row) => sum.plus(row.total), new Prisma.Decimal(0))
    .toFixed(2);
  return {
    activeDeals: stages.reduce((sum, row) => sum + row.count, 0),
    totalValue: money(totalValue, currency),
    stages: items,
  };
}

export function toActivityItem(row: ActivityRow) {
  return {
    id: row.id,
    type: row.type,
    subject: row.subject,
    body: shorten(row.body, BODY_LENGTH),
    occurredAt: row.occurredAt.toISOString(),
    record: toLinked(row),
  };
}

/** Every month in `months` (oldest first), zero when nothing was won. */
export function toSales(
  year: { number: number; totals: YearRow },
  months: string[],
  rows: MonthRow[],
  currency: string,
  unpaid: YearRow,
): AgentSalesDto {
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  return {
    year: year.number,
    yearCount: year.totals.count,
    yearValue: money(year.totals.value, currency),
    monthly: months.map((month) => ({
      month,
      count: byMonth.get(month)?.count ?? 0,
      value: money(byMonth.get(month)?.value ?? '0.00', currency),
    })),
    unpaidCommission: {
      count: unpaid.count,
      value: money(unpaid.value, currency),
    },
  };
}
