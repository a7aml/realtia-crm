import type { RecordType } from "@/features/documents/types";
import { apiRequest } from "@/lib/api-client";
import type {
  Task,
  TaskFilters,
  TaskInput,
  TaskPage,
  TaskStatus,
  TaskView,
} from "../types";

const BASE = "/tasks";

export interface TaskListQuery {
  page: number;
  pageSize: number;
  view?: TaskView;
  record?: { type: RecordType; id: string };
  includeClosed?: boolean;
  filters?: TaskFilters;
}

function queryString(query: TaskListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.view) params.set("view", query.view);
  if (query.record) {
    params.set("recordType", query.record.type);
    params.set("recordId", query.record.id);
  }
  if (query.includeClosed) params.set("includeClosed", "true");
  const filters = query.filters;
  if (filters?.search.trim()) params.set("search", filters.search.trim());
  if (filters && filters.priority !== "ALL") {
    params.set("priority", filters.priority);
  }
  if (filters && filters.recordType !== "ALL") {
    params.set("recordType", filters.recordType);
  }
  return params.toString();
}

export const tasksApi = {
  list: (query: TaskListQuery) =>
    apiRequest<TaskPage>(`${BASE}?${queryString(query)}`),

  create: (input: TaskInput) =>
    apiRequest<Task>(BASE, { method: "POST", body: input }),

  update: (id: string, input: Partial<TaskInput>) =>
    apiRequest<Task>(`${BASE}/${id}`, { method: "PATCH", body: input }),

  changeStatus: (id: string, status: TaskStatus) =>
    apiRequest<Task>(`${BASE}/${id}/status`, {
      method: "POST",
      body: { status },
    }),

  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),
};
