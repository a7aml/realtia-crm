"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { agentsApi } from "@/features/agents/api/agents-api";
import { adminDashboardApi } from "../api/admin-dashboard-api";
import type {
  Commissions,
  DashboardFilters,
  DashboardKpis,
  LeadSources,
  PipelineByStage,
  RevenueTrend,
  TopAgents,
} from "../types";

const KEY = "admin-dashboard";

interface SectionData {
  kpis: DashboardKpis;
  pipeline: PipelineByStage;
  revenueTrend: RevenueTrend;
  topAgents: TopAgents;
  leadSources: LeadSources;
  commissions: Commissions;
}

/** A filtered section; the previous figures stay visible while new ones load. */
export function useDashboardSection<S extends keyof SectionData>(
  section: S,
  filters: DashboardFilters,
  enabled = true,
) {
  return useQuery<SectionData[S]>({
    queryKey: [KEY, section, filters],
    queryFn: () =>
      adminDashboardApi[section](filters) as Promise<SectionData[S]>,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useRecentAdminActivity() {
  return useQuery({
    queryKey: [KEY, "activity"],
    queryFn: adminDashboardApi.activity,
  });
}

const MAX_AGENTS = 100;

/** Agents for the filter (all statuses: a suspended agent still has history). */
export function useAgentOptions() {
  return useQuery({
    queryKey: ["agents", "options"],
    queryFn: () =>
      agentsApi.list({
        page: 1,
        pageSize: MAX_AGENTS,
        search: "",
        status: "ALL",
        sort: "name",
        order: "asc",
      }),
    select: (list) =>
      list.items.map((agent) => ({
        value: agent.id,
        label: `${agent.firstName} ${agent.lastName}`,
      })),
  });
}
