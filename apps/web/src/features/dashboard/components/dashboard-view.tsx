"use client";

import { useState } from "react";
import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import { useDashboardSummary } from "../hooks/use-dashboard-data";
import type { DashboardPeriod } from "../types";
import { ActivityFeed } from "./activity-feed";
import { DashboardHeader } from "./dashboard-header";
import { KpiRow } from "./kpi-row";
import { PipelinePreview } from "./pipeline-preview";
import { QuickActions } from "./quick-actions";
import { SalesTarget } from "./sales-target";
import { TasksDueToday } from "./tasks-due-today";
import { TodayViewings } from "./today-viewings";

/** The agent's home: today's work first, then the pipeline and performance. */
export function DashboardView() {
  const [period, setPeriod] = useState<DashboardPeriod>("this-month");
  const { data: user } = useCurrentUser();
  const summary = useDashboardSummary(period);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      <DashboardHeader
        firstName={user?.firstName ?? ""}
        summary={summary.data}
        period={period}
        onPeriodChange={setPeriod}
      />
      <KpiRow
        summary={summary.data}
        error={summary.error}
        onRetry={() => void summary.refetch()}
      />
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <TodayViewings />
        </div>
        <TasksDueToday />
      </div>
      <PipelinePreview />
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ActivityFeed />
        </div>
        <div className="flex flex-col gap-6">
          <SalesTarget />
          <QuickActions />
        </div>
      </div>
    </div>
  );
}
