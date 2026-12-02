import type {
  TaskPriority,
  TaskStatus,
} from '../../generated/prisma/client.js';
import type { RecordType } from '../access/linked-records.js';

/** The groups of the tasks page (tasks.md §4). */
export const TASK_VIEWS = [
  'overdue',
  'today',
  'upcoming',
  'no-date',
  'done',
] as const;
export type TaskView = (typeof TASK_VIEWS)[number];

/** Done and cancelled tasks stay on the tasks page this long (§4). */
export const DONE_VISIBLE_DAYS = 30;

export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 2000;

/** A task with what the lists and the access checks need. */
export interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  dueAt: Date | null;
  status: TaskStatus;
  priority: TaskPriority;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assignedToId: string;
  assigneeFirstName: string;
  assigneeLastName: string;
  createdById: string;
  creatorFirstName: string;
  creatorLastName: string;
  recordType: RecordType | null;
  recordId: string | null;
  recordLabel: string | null;
  recordAgentProfileId: string | null;
  recordDeleted: boolean;
  sharedListing: boolean;
  listingAgentId: string | null;
}

/** The list filters after validation. */
export interface TaskFilter {
  /** One record's tasks (its page), or null for the tasks page. */
  record: { type: RecordType; id: string } | null;
  /** A group of the tasks page; null on a record page. */
  view: TaskView | null;
  /** On a record page: include done and cancelled tasks. */
  includeClosed: boolean;
  status: TaskStatus | null;
  priority: TaskPriority | null;
  recordType: RecordType | null;
  search: string | null;
}

/** Instants the groups are cut at, in the agency's time zone. */
export interface TaskClock {
  now: Date;
  todayStart: Date;
  todayEnd: Date;
  doneSince: Date;
}
