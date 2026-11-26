import { apiRequest } from "@/lib/api-client";
import type {
  AgentDetail,
  AgentInput,
  AgentList,
  AgentListQuery,
  OpenRecords,
} from "../types";

const BASE = "/admin/agents";

export type NewAgentInput = AgentInput & { temporaryPassword?: string };

function toSearchParams(query: AgentListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    order: query.order,
  });
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.status !== "ALL") params.set("status", query.status);
  return params.toString();
}

/** Temporary passwords come back once and are never stored by the client. */
export const agentsApi = {
  list: (query: AgentListQuery) =>
    apiRequest<AgentList>(`${BASE}?${toSearchParams(query)}`),

  get: (id: string) => apiRequest<AgentDetail>(`${BASE}/${id}`),

  openRecords: (id: string) =>
    apiRequest<OpenRecords>(`${BASE}/${id}/open-records`),

  create: (input: NewAgentInput) =>
    apiRequest<{ agent: AgentDetail; temporaryPassword: string }>(BASE, {
      method: "POST",
      body: input,
    }),

  update: (id: string, input: Partial<AgentInput>) =>
    apiRequest<AgentDetail>(`${BASE}/${id}`, { method: "PATCH", body: input }),

  resetPassword: (id: string) =>
    apiRequest<{ temporaryPassword: string }>(`${BASE}/${id}/reset-password`, {
      method: "POST",
      body: {},
    }),

  suspend: (id: string) =>
    apiRequest<AgentDetail>(`${BASE}/${id}/suspend`, { method: "POST" }),

  reactivate: (id: string) =>
    apiRequest<AgentDetail>(`${BASE}/${id}/reactivate`, { method: "POST" }),

  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),
};
