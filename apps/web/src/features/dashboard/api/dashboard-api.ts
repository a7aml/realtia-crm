import { apiRequest } from "@/lib/api-client";
import type {
  ActivityItem,
  DashboardPeriod,
  DashboardSummary,
  DueTask,
  PipelinePreview,
  SalesSummary,
  TodayViewing,
} from "../types";
import {
  toActivity,
  toDueTasks,
  toPipeline,
  toSales,
  toSummary,
  toTodayViewings,
} from "./dashboard-adapters";
import type {
  AgentActivity,
  AgentPipeline,
  AgentSales,
  AgentSummary,
  DueTasksResponse,
  TodayViewingsResponse,
} from "./dashboard-contract";

const BASE = "/agent/dashboard";

/** The signed-in agent's dashboard (docs/business/agent-dashboard.md). */
export const dashboardApi = {
  getSummary: async (period: DashboardPeriod): Promise<DashboardSummary> =>
    toSummary(
      await apiRequest<AgentSummary>(`${BASE}/summary?period=${period}`),
      period,
    ),
  getTodayViewings: async (): Promise<TodayViewing[]> =>
    toTodayViewings(
      await apiRequest<TodayViewingsResponse>(`${BASE}/viewings/today`),
    ),
  getTasksDueToday: async (): Promise<DueTask[]> =>
    toDueTasks(await apiRequest<DueTasksResponse>(`${BASE}/tasks/due`)),
  getPipelinePreview: async (): Promise<PipelinePreview> =>
    toPipeline(await apiRequest<AgentPipeline>(`${BASE}/pipeline`)),
  getRecentActivity: async (): Promise<ActivityItem[]> =>
    toActivity(await apiRequest<AgentActivity>(`${BASE}/activity`)),
  getSales: async (): Promise<SalesSummary> =>
    toSales(await apiRequest<AgentSales>(`${BASE}/sales`)),
};
