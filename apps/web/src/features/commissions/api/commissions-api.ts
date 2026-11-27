import { apiRequest } from "@/lib/api-client";
import type {
  CancelReason,
  Commission,
  CommissionDetail,
  CommissionFilters,
  CommissionList,
  CommissionListQuery,
  CommissionTotals,
} from "../types";

const BASE = "/commissions";

function filterParams(filters: CommissionFilters): URLSearchParams {
  const params = new URLSearchParams({ period: filters.period });
  if (filters.period === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  }
  if (filters.basis !== "ALL") params.set("basis", filters.basis);
  if (filters.agentId) params.set("agentId", filters.agentId);
  return params;
}

/** The API scopes reads to the viewer; writes are for admins only. */
export const commissionsApi = {
  list: (query: CommissionListQuery) => {
    const params = filterParams(query);
    params.set("page", String(query.page));
    params.set("pageSize", String(query.pageSize));
    params.set("sort", query.sort);
    params.set("order", query.order);
    if (query.status !== "ALL") params.set("status", query.status);
    return apiRequest<CommissionList>(`${BASE}?${params.toString()}`);
  },

  totals: (filters: CommissionFilters) =>
    apiRequest<CommissionTotals>(
      `${BASE}/totals?${filterParams(filters).toString()}`,
    ),

  get: (id: string) => apiRequest<CommissionDetail>(`${BASE}/${id}`),

  approve: (ids: string[]) =>
    apiRequest<{ items: Commission[] }>(`${BASE}/approve`, {
      method: "POST",
      body: { ids },
    }),

  pay: (input: { ids: string[]; paidAt: string; paymentReference: string }) =>
    apiRequest<{ items: Commission[] }>(`${BASE}/pay`, {
      method: "POST",
      body: input,
    }),

  adjust: (id: string, input: { amount: string; reason: string }) =>
    apiRequest<CommissionDetail>(`${BASE}/${id}/adjust`, {
      method: "POST",
      body: input,
    }),

  cancel: (id: string, input: { reason: CancelReason; note?: string }) =>
    apiRequest<CommissionDetail>(`${BASE}/${id}/cancel`, {
      method: "POST",
      body: input,
    }),
};
