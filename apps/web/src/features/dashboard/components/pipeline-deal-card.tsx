"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatMoney } from "@/lib/format";
import type { PipelineDeal } from "../types";

/**
 * Compact deal card. Its lane has radius 12px and padding 8px, so the card
 * uses the 4px radius (inner = outer − padding). The next step sits on its
 * own line so nothing overlaps the price.
 */
export function PipelineDealCard({ deal }: { deal: PipelineDeal }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-sm border bg-card p-3">
      <Tooltip>
        <TooltipTrigger
          render={<span tabIndex={0} />}
          className="truncate rounded-sm text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {deal.propertyTitle}
        </TooltipTrigger>
        <TooltipContent>{deal.propertyTitle}</TooltipContent>
      </Tooltip>
      <span className="truncate text-xs text-muted-foreground">
        {deal.clientName}
      </span>
      <span className="text-sm font-semibold tabular-nums">
        {deal.value ? formatMoney(deal.value) : "No value yet"}
      </span>
      <span className="text-xs text-muted-foreground">
        {deal.nextStep ?? "No next step planned"}
      </span>
    </li>
  );
}
