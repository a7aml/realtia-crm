import { apiRequest } from "@/lib/api-client";
import type {
  Commissions,
  DashboardFilters,
  DashboardKpis,
  LeadSources,
  PipelineByStage,
  RecentActivity,
  RevenueTrend,
  TopAgents,
} from "../types";

const BASE = "/admin/dashboard";

function toSearchParams(filters: DashboardFilters): string {
  const params = new URLSearchParams({ period: filters.period });
  if (filters.period === "custom") {
    params.set("from", filters.from);
    params.set("to", filters.to);
  }
  if (filters.agentId !== "all") params.set("agentId", filters.agentId);
  return params.toString();
}

const section =
  <T>(path: string) =>
  (filters: DashboardFilters) =>
    apiRequest<T>(`${BASE}/${path}?${toSearchParams(filters)}`);

/** One request per section, so a slow or failing one doesn't block the rest. */
export const adminDashboardApi = {
  kpis: section<DashboardKpis>("kpis"),
  pipeline: section<PipelineByStage>("pipeline"),
  revenueTrend: section<RevenueTrend>("revenue-trend"),
  topAgents: section<TopAgents>("top-agents"),
  leadSources: section<LeadSources>("lead-sources"),
  commissions: section<Commissions>("commissions"),
  /** The latest admin actions; not filtered. */
  activity: () => apiRequest<RecentActivity>(`${BASE}/activity`),
};
