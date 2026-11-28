import { apiRequest } from "@/lib/api-client";
import type {
  ExportItem,
  ReportFilters,
  ReportResult,
  ReportType,
  TableWindow,
} from "../types";

/** The filters as the API takes them (reports.md §1). */
export function filterParams(filters: ReportFilters): Record<string, string> {
  const params: Record<string, string> = { period: filters.period };
  if (filters.period === "custom") {
    params.from = filters.from;
    params.to = filters.to;
  }
  if (filters.agentId !== "all") params.agentId = filters.agentId;
  if (filters.dealType !== "all") params.dealType = filters.dealType;
  return params;
}

export const reportsApi = {
  report: <S, C>(
    type: ReportType,
    filters: ReportFilters,
    table: TableWindow,
  ) => {
    const params = new URLSearchParams({
      ...filterParams(filters),
      page: String(table.page),
      pageSize: String(table.pageSize),
      order: table.order,
    });
    if (table.sort) params.set("sort", table.sort);
    return apiRequest<ReportResult<S, C>>(
      `/reports/${type}?${params.toString()}`,
    );
  },
};

export const exportsApi = {
  create: (type: ReportType, filters: ReportFilters) =>
    apiRequest<ExportItem>("/exports", {
      method: "POST",
      body: { reportType: type, ...filterParams(filters) },
    }),
  list: () => apiRequest<ExportItem[]>("/exports"),
  download: (id: string) =>
    apiRequest<{ url: string; expiresAt: string }>(`/exports/${id}/download`),
};
