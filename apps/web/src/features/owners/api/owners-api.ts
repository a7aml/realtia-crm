import { apiRequest } from "@/lib/api-client";
import type {
  OwnerDetail,
  OwnerInput,
  OwnerList,
  OwnerListQuery,
} from "../types";

const BASE = "/owners";

function toSearchParams(query: OwnerListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    order: query.order,
  });
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.type !== "ALL") params.set("type", query.type);
  if (query.agentId !== "ALL") params.set("agentId", query.agentId);
  return params.toString();
}

/** The API scopes every call to what the signed-in user may see. */
export const ownersApi = {
  list: (query: OwnerListQuery) =>
    apiRequest<OwnerList>(`${BASE}?${toSearchParams(query)}`),

  get: (id: string) => apiRequest<OwnerDetail>(`${BASE}/${id}`),

  create: (input: OwnerInput) =>
    apiRequest<OwnerDetail>(BASE, { method: "POST", body: input }),

  update: (id: string, input: Partial<OwnerInput>) =>
    apiRequest<OwnerDetail>(`${BASE}/${id}`, { method: "PATCH", body: input }),

  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),
};
