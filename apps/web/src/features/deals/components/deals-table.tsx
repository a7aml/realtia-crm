"use client";

import Link from "next/link";
import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/format";
import { DEAL_STAGE } from "@/lib/status-colors";
import {
  DEAL_TYPE_LABELS,
  DEALS_BASE_PATH,
  type DealCard,
  type DealsMode,
  personName,
} from "../types";
import { DealMoveMenu } from "./deal-move-menu";
import type { StageAction } from "./deal-stage-dialogs";

const LINK_CLASS =
  "rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

/** The deals list (deals.md §5), newest stage change first. */
export function DealsTable({
  deals,
  mode,
  showAgent,
  isFetching,
  onAction,
}: {
  deals: DealCard[];
  mode: DealsMode;
  showAgent: boolean;
  isFetching: boolean;
  onAction: (action: StageAction) => void;
}) {
  return (
    <div
      className={cn(
        "overflow-x-auto rounded-lg border",
        isFetching && "opacity-60",
      )}
      aria-busy={isFetching}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Listing</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Value</TableHead>
            {showAgent && <TableHead>Agent</TableHead>}
            <TableHead>Created</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {deals.map((deal) => {
            const stage = DEAL_STAGE[deal.stage];
            return (
              <TableRow key={deal.id}>
                <TableCell className="max-w-64">
                  <Link
                    href={`${DEALS_BASE_PATH[mode]}/${deal.id}`}
                    className={cn(LINK_CLASS, "block truncate")}
                  >
                    {deal.property.title}
                  </Link>
                </TableCell>
                <TableCell>{personName(deal.client)}</TableCell>
                <TableCell>
                  <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
                </TableCell>
                <TableCell>{DEAL_TYPE_LABELS[deal.dealType]}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {deal.value ? formatMoney(deal.value) : "—"}
                </TableCell>
                {showAgent && <TableCell>{personName(deal.agent)}</TableCell>}
                <TableCell className="tabular-nums">
                  {formatDate(deal.createdAt)}
                </TableCell>
                <TableCell>
                  <DealMoveMenu deal={deal} onAction={onAction} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
