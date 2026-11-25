import type {
  ActivityItem,
  DashboardPeriod,
  DashboardSummary,
  DueTask,
  PipelinePreview,
  SalesTarget,
  TodayViewing,
} from "../types";
import {
  MOCK_ACTIVITY,
  MOCK_SALES_TARGET,
  MOCK_SUMMARY,
  MOCK_TASKS,
  MOCK_VIEWINGS,
} from "./mock-data";
import { MOCK_PIPELINE } from "./mock-pipeline";

/**
 * Dashboard data access. Returns sample data until the API endpoints exist;
 * swap each body for an apiRequest(...) call without touching components.
 */
export const dashboardApi = {
  // The period will become a query parameter on the real endpoint.
  getSummary(period: DashboardPeriod): Promise<DashboardSummary> {
    void period;
    return Promise.resolve(MOCK_SUMMARY);
  },
  getTodayViewings(): Promise<TodayViewing[]> {
    return Promise.resolve(MOCK_VIEWINGS);
  },
  getTasksDueToday(): Promise<DueTask[]> {
    return Promise.resolve(MOCK_TASKS);
  },
  getPipelinePreview(): Promise<PipelinePreview> {
    return Promise.resolve(MOCK_PIPELINE);
  },
  getRecentActivity(): Promise<ActivityItem[]> {
    return Promise.resolve(MOCK_ACTIVITY);
  },
  getSalesTarget(): Promise<SalesTarget> {
    return Promise.resolve(MOCK_SALES_TARGET);
  },
};
