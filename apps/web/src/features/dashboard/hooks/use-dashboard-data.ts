"use client";

import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "../api/dashboard-api";
import type { DashboardPeriod } from "../types";

const KEY = "dashboard";

export function useDashboardSummary(period: DashboardPeriod) {
  return useQuery({
    queryKey: [KEY, "summary", period],
    queryFn: () => dashboardApi.getSummary(period),
  });
}

export function useTodayViewings() {
  return useQuery({
    queryKey: [KEY, "viewings-today"],
    queryFn: dashboardApi.getTodayViewings,
  });
}

export function useTasksDueToday() {
  return useQuery({
    queryKey: [KEY, "tasks-today"],
    queryFn: dashboardApi.getTasksDueToday,
  });
}

export function usePipelinePreview() {
  return useQuery({
    queryKey: [KEY, "pipeline"],
    queryFn: dashboardApi.getPipelinePreview,
  });
}

export function useRecentActivity() {
  return useQuery({
    queryKey: [KEY, "activity"],
    queryFn: dashboardApi.getRecentActivity,
  });
}

export function useSalesTarget() {
  return useQuery({
    queryKey: [KEY, "sales-target"],
    queryFn: dashboardApi.getSalesTarget,
  });
}
