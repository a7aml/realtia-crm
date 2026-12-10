"use client";

import { SectionError } from "@/components/data-states";
import { Reveal } from "@/components/motion/reveal";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardSummary } from "../types";
import { KpiCard } from "./kpi-card";

interface KpiRowProps {
  summary: DashboardSummary | undefined;
  error: unknown;
  onRetry: () => void;
}

const GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-4";

export function KpiRow({ summary, error, onRetry }: KpiRowProps) {
  if (error) {
    return <SectionError error={error} onRetry={onRetry} />;
  }
  if (!summary) {
    return (
      <div className={GRID} aria-busy="true" aria-label="Loading figures">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index}>
            <CardContent className="flex flex-col gap-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }
  return (
    <section aria-label="Key figures" className={GRID}>
      {summary.kpis.map((kpi, index) => (
        <Reveal key={kpi.id} index={index} className="grid">
          <KpiCard kpi={kpi} />
        </Reveal>
      ))}
    </section>
  );
}
