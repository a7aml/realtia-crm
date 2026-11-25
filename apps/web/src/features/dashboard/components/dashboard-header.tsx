"use client";

import { Plus } from "lucide-react";
import { UnavailableAction } from "@/components/unavailable-action";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDayLong } from "@/lib/format";
import type { DashboardPeriod, DashboardSummary } from "../types";
import { PeriodSelect } from "./period-select";

interface DashboardHeaderProps {
  firstName: string;
  summary: DashboardSummary | undefined;
  period: DashboardPeriod;
  onPeriodChange: (period: DashboardPeriod) => void;
}

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function DashboardHeader(props: DashboardHeaderProps) {
  const { firstName, summary, period, onPeriodChange } = props;
  const now = new Date();
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold text-balance">
          {greeting(now)}, {firstName}
        </h1>
        {summary ? (
          <p className="text-sm text-muted-foreground">
            You have {plural(summary.todayViewings, "viewing")} and{" "}
            {plural(summary.todayTasks, "task")} today, {formatDayLong(now)}.
          </p>
        ) : (
          <Skeleton className="h-5 w-72" />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PeriodSelect value={period} onChange={onPeriodChange} />
        <UnavailableAction>
          <Button>
            <Plus aria-hidden="true" />
            New deal
          </Button>
        </UnavailableAction>
      </div>
    </div>
  );
}
