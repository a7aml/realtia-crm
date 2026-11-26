import { apiRequest } from "@/lib/api-client";
import type { ViewingStatus } from "@/lib/status-colors";
import type {
  NewViewingInput,
  RescheduleInput,
  Viewing,
  ViewingList,
  ViewingListQuery,
} from "../types";

const BASE = "/viewings";

function toSearchParams(query: ViewingListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    order: query.order,
  });
  for (const key of [
    "from",
    "to",
    "status",
    "propertyId",
    "clientId",
    "agentId",
  ] as const) {
    const value = query[key];
    if (value) params.set(key, value);
  }
  return params.toString();
}

/** The API scopes every call to what the signed-in user may see. */
export const viewingsApi = {
  list: (query: ViewingListQuery) =>
    apiRequest<ViewingList>(`${BASE}?${toSearchParams(query)}`),

  get: (id: string) => apiRequest<Viewing>(`${BASE}/${id}`),

  create: (input: NewViewingInput) =>
    apiRequest<Viewing>(BASE, { method: "POST", body: input }),

  reschedule: (id: string, input: RescheduleInput) =>
    apiRequest<Viewing>(`${BASE}/${id}/reschedule`, {
      method: "PATCH",
      body: input,
    }),

  changeStatus: (
    id: string,
    input: { status: ViewingStatus; cancelReason?: string },
  ) =>
    apiRequest<Viewing>(`${BASE}/${id}/status`, {
      method: "POST",
      body: input,
    }),

  saveFeedback: (id: string, input: { feedback: string; rating: number }) =>
    apiRequest<Viewing>(`${BASE}/${id}/feedback`, {
      method: "PUT",
      body: input,
    }),
};
