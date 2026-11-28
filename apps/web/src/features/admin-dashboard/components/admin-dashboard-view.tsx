"use client";

import { useState } from "react";
import type { DashboardFilters } from "../types";
import { PipelineSection, RevenueTrendSection } from "./dashboard-charts";
import { DashboardFiltersBar, isRangeComplete } from "./dashboard-filters";
import {
  CommissionsSection,
  LeadSourcesSection,
  TopAgentsSection,
} from "./dashboard-tables";
import { KpiRow } from "./kpi-row";
import { RecentActivitySection } from "./recent-activity";
import { UnassignedWorkBadge } from "@/features/reassignment/components/unassigned-work-view";

const INITIAL_FILTERS: DashboardFilters = {
  period: "this-month",
  from: "",
  to: "",
  agentId: "all",
};

/** Agency overview for admins (docs/business/admin.md §4). */
export function AdminDashboardView() {
  const [filters, setFilters] = useState<DashboardFilters>(INITIAL_FILTERS);
  // An incomplete custom range keeps the last figures until it is valid.
  const enabled = isRangeComplete(filters);
  const section = { filters, enabled };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            How the agency is doing: revenue, pipeline and agent performance.
          </p>
        </div>
        <DashboardFiltersBar value={filters} onChange={setFilters} />
      </div>
      <UnassignedWorkBadge />
      <KpiRow {...section} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <RevenueTrendSection {...section} />
        <PipelineSection {...section} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <TopAgentsSection {...section} />
        <LeadSourcesSection {...section} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <CommissionsSection {...section} />
        <div className="min-w-0 xl:col-span-2">
          <RecentActivitySection />
        </div>
      </div>
    </div>
  );
}
