"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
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
