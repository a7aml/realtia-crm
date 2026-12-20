import { apiRequest } from "@/lib/api-client";
import type { AuditActor, AuditFilters, AuditPage } from "../types";

/** The filters as the API (and the CSV export) take them. */
export function auditFilterParams(
  filters: AuditFilters,
): Record<string, string> {
  const params: Record<string, string> = { period: filters.period };
  if (filters.period === "custom") {
    params.from = filters.from;
    params.to = filters.to;
  }
  if (filters.actorId !== "all") params.actorId = filters.actorId;
  if (filters.entityType !== "all") params.entityType = filters.entityType;
  if (filters.action !== "all") params.action = filters.action;
  if (filters.source !== "all") params.source = filters.source;
  if (filters.entityId) params.entityId = filters.entityId;
  return params;
}

export const auditLogApi = {
  page: (filters: AuditFilters, after: string | null) => {
    const params = new URLSearchParams(auditFilterParams(filters));
    if (after) params.set("after", after);
    return apiRequest<AuditPage>(`/admin/audit-log?${params.toString()}`);
  },
  actors: () => apiRequest<AuditActor[]>("/admin/audit-log/actors"),
};
