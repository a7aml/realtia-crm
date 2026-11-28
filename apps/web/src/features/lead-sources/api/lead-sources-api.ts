import { apiRequest } from "@/lib/api-client";

export interface LeadSourceRow {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  isSystem: boolean;
  /** Clients created in the period. */
  clients: number;
  /** Deals won in the period. */
  wonDeals: number;
  /** Won deals ÷ clients (null without clients). */
  conversionRate: number | null;
  /** Clients using it, all time (delete needs 0). */
  totalClients: number;
}

export type StatsPeriod =
  "this-month" | "last-month" | "this-quarter" | "this-year" | "custom";

export interface StatsQuery {
  period: StatsPeriod;
  from: string;
  to: string;
}

const BASE = "/lead-sources";

/** Admin management (lead-sources.md §1). */
export const leadSourcesApi = {
  stats: (query: StatsQuery) => {
    const params = new URLSearchParams({ period: query.period });
    if (query.period === "custom") {
      params.set("from", query.from);
      params.set("to", query.to);
    }
    return apiRequest<{ items: LeadSourceRow[] }>(
      `${BASE}/admin?${params.toString()}`,
    );
  },
  create: (name: string) =>
    apiRequest<LeadSourceRow>(BASE, { method: "POST", body: { name } }),
  rename: (id: string, name: string) =>
    apiRequest<LeadSourceRow>(`${BASE}/${id}`, {
      method: "PATCH",
      body: { name },
    }),
  setActive: (id: string, isActive: boolean) =>
    apiRequest<LeadSourceRow>(
      `${BASE}/${id}/${isActive ? "reactivate" : "deactivate"}`,
      { method: "POST" },
    ),
  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),
  reorder: (ids: string[]) =>
    apiRequest<{ items: unknown[] }>(`${BASE}/order`, {
      method: "PUT",
      body: { ids },
    }),
};
