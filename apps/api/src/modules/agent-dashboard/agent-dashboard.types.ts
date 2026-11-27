import type {
  ActivityType,
  DealStage,
  TaskPriority,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';

/** Whose dashboard: the agent profile (deals, viewings, clients) and user (tasks, activities). */
export interface DashboardOwner {
  agentProfileId: string;
  userId: string;
}

export interface FigureQuery extends DashboardOwner {
  period: DateRange;
  previous: DateRange;
  today: DateRange;
  now: Date;
  currency: string;
}

/** One row of database aggregates; money as decimal strings. */
export interface SummaryRow {
  todayViewings: number;
  todayTasks: number;
  openDeals: number;
  openValue: string;
  viewingsCompleted: number;
  viewingsUpcoming: number;
  viewingsCompletedBefore: number;
  newLeads: number;
  newLeadsBefore: number;
  wonCount: number;
  wonValue: string;
  wonCountBefore: number;
  wonValueBefore: string;
}

export interface TodayViewingRow {
  id: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: ViewingStatus;
  propertyId: string;
  propertyTitle: string;
  district: string | null;
  bedrooms: number | null;
  sizeSqm: string | null;
  price: string;
  currency: string;
  clientId: string;
  clientFirstName: string;
  clientLastName: string;
  clientNotes: string | null;
}

export type RecordType = 'Deal' | 'Client' | 'Property' | 'Owner';

export interface LinkedRecordRow {
  recordType: RecordType | null;
  recordId: string | null;
  recordName: string | null;
}

export interface DueTaskRow extends LinkedRecordRow {
  id: string;
  title: string;
  dueAt: Date | null;
  priority: TaskPriority;
}

export interface StageRow {
  stage: DealStage;
  count: number;
  total: string;
}

export interface TopDealRow {
  id: string;
  stage: DealStage;
  value: string | null;
  currency: string;
  propertyTitle: string;
  clientFirstName: string;
  clientLastName: string;
  nextStep: string | null;
}

export interface ActivityRow extends LinkedRecordRow {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  occurredAt: Date;
}

export interface MonthRow {
  month: string;
  count: number;
  value: string;
}

export interface YearRow {
  count: number;
  value: string;
}
