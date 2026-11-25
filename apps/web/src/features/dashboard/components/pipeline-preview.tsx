"use client";

import { ArrowRight, KanbanSquare } from "lucide-react";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { UnavailableAction } from "@/components/unavailable-action";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/format";
import { DEAL_STAGE, TONE_DOT_CLASSES } from "@/lib/status-colors";
import { usePipelinePreview } from "../hooks/use-dashboard-data";
import type { PipelineStage } from "../types";
import { PipelineDealCard } from "./pipeline-deal-card";

// Lanes are flat tinted columns (no border, no shadow); only deals are cards.
const LANE =
  "flex w-60 shrink-0 flex-col gap-2 rounded-lg bg-muted p-2 xl:w-auto xl:min-w-0 xl:flex-1 xl:basis-0";

function StageLane({ stage }: { stage: PipelineStage }) {
  const { label, tone } = DEAL_STAGE[stage.stage];
  return (
    <section aria-label={`${label} stage`} className={LANE}>
      <header className="flex items-center justify-between gap-2 px-1 py-1">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span
            className={cn("size-2 rounded-full", TONE_DOT_CLASSES[tone])}
            aria-hidden="true"
          />
          {label}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {stage.count} · {formatMoney(stage.total, { compact: true })}
        </span>
      </header>
      {stage.deals.length === 0 ? (
        <p className="px-1 py-2 text-xs text-muted-foreground">No deals</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {stage.deals.map((deal) => (
            <PipelineDealCard key={deal.id} deal={deal} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PipelineBody() {
  const { data, error, refetch } = usePipelinePreview();
  if (error)
    return <SectionError error={error} onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <div
        className="flex gap-3 overflow-hidden"
        aria-busy="true"
        aria-label="Loading pipeline"
      >
        {[0, 1, 2, 3, 4, 5].map((lane) => (
          <Skeleton key={lane} className="h-48 w-60 shrink-0 xl:flex-1" />
        ))}
      </div>
    );
  }
  if (data.activeDeals === 0) {
    return <EmptyState icon={KanbanSquare} title="No active deals" />;
  }
  return (
    // Scrolls inside its own container on small screens (no page scroll).
    <div
      className="-mx-1 overflow-x-auto px-1 pb-2"
      tabIndex={0}
      aria-label="Deal stages"
    >
      <div className="flex gap-3">
        {data.stages.map((stage) => (
          <StageLane key={stage.stage} stage={stage} />
        ))}
      </div>
    </div>
  );
}

export function PipelinePreview() {
  const { data } = usePipelinePreview();
  return (
    <section aria-labelledby="pipeline-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 id="pipeline-title" className="text-lg font-semibold">
            Deals pipeline
          </h2>
          {data && (
            <p className="text-sm text-muted-foreground">
              {data.activeDeals} active deals worth{" "}
              <span className="tabular-nums">
                {formatMoney(data.totalValue)}
              </span>
            </p>
          )}
        </div>
        <UnavailableAction>
          <Button variant="ghost" className="text-primary">
            Open full pipeline
            <ArrowRight aria-hidden="true" />
          </Button>
        </UnavailableAction>
      </div>
      <PipelineBody />
    </section>
  );
}
