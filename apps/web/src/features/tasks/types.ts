import type { RecordType } from "@/features/documents/types";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";
export type TaskView = "overdue" | "today" | "upcoming" | "no-date" | "done";
export type TasksMode = "agent" | "admin";

export interface TaskLink {
  type: RecordType;
  id: string;
  label: string;
  /** False when the record is no longer the agent's. */
  canOpen: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  completedAt: string | null;
  createdAt: string;
  assignedTo: { id: string; name: string };
  createdBy: { id: string; name: string };
  record: TaskLink | null;
  isOverdue: boolean;
  canEdit: boolean;
  canDelete: boolean;
  nextStatuses: TaskStatus[];
}

export interface TaskPage {
  items: Task[];
  page: number;
  pageSize: number;
  total: number;
  /** On one record's page: whether the user may add tasks to it. */
  canAdd: boolean | null;
}

export interface TaskFilters {
  search: string;
  priority: TaskPriority | "ALL";
  recordType: RecordType | "ALL";
}

export interface TaskInput {
  title: string;
  description?: string | null;
  dueAt?: string | null;
  priority?: TaskPriority;
  record?: { type: RecordType; id: string } | null;
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

/** The groups of /tasks (tasks.md §4), in page order. */
export const TASK_GROUPS: { view: TaskView; title: string }[] = [
  { view: "overdue", title: "Overdue" },
  { view: "today", title: "Today" },
  { view: "upcoming", title: "Upcoming" },
  { view: "no-date", title: "No due date" },
  { view: "done", title: "Done (last 30 days)" },
];

/** The status buttons, as people read them. */
export const MOVE_LABELS: Record<TaskStatus, string> = {
  TODO: "Back to to do",
  IN_PROGRESS: "Start",
  DONE: "Mark done",
  CANCELLED: "Cancel task",
};

export const isOpen = (status: TaskStatus) =>
  status === "TODO" || status === "IN_PROGRESS";
