import { apiRequest } from "@/lib/api-client";
import type { ClientStatus } from "@/lib/status-colors";
import type {
  ClientDetail,
  ClientInput,
  ClientList,
  ClientListQuery,
  ClientPreferences,
  LeadSource,
} from "../types";

const BASE = "/clients";

function toSearchParams(query: ClientListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    order: query.order,
  });
  const optional: [string, string][] = [
    ["search", query.search.trim()],
    ["status", query.status],
    ["intent", query.intent],
    ["leadSourceId", query.leadSourceId],
    ["agentId", query.agentId],
  ];
  for (const [name, value] of optional) {
    if (value && value !== "ALL") params.set(name, value);
  }
  return params.toString();
}

/** The API scopes every call to what the signed-in user may see. */
export const clientsApi = {
  list: (query: ClientListQuery) =>
    apiRequest<ClientList>(`${BASE}?${toSearchParams(query)}`),

  get: (id: string) => apiRequest<ClientDetail>(`${BASE}/${id}`),

  create: (input: ClientInput) =>
    apiRequest<ClientDetail>(BASE, { method: "POST", body: input }),

  update: (id: string, input: Partial<ClientInput>) =>
    apiRequest<ClientDetail>(`${BASE}/${id}`, { method: "PATCH", body: input }),

  changeStatus: (
    id: string,
    input: { status: ClientStatus; lostReason?: string },
  ) =>
    apiRequest<ClientDetail>(`${BASE}/${id}/status`, {
      method: "POST",
      body: input,
    }),

  savePreferences: (id: string, preferences: Partial<ClientPreferences>) =>
    apiRequest<ClientDetail>(`${BASE}/${id}/preferences`, {
      method: "PUT",
      body: preferences,
    }),

  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),

  leadSources: () => apiRequest<{ items: LeadSource[] }>("/lead-sources"),
};
