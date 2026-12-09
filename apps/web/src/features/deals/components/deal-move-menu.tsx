"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DEAL_STAGE } from "@/lib/status-colors";
import { describeDealError } from "../error-messages";
import { useMoveDeal } from "../hooks/use-deals";
import { type DealCard, REQUIREMENT_LABELS } from "../types";
import type { StageAction } from "./deal-stage-dialogs";

export function hasMoves(deal: DealCard): boolean {
  const { moves } = deal;
  return Boolean(
    moves.forward || moves.back || moves.canLose || moves.canReopen,
  );
}

/** A forward move needs no confirmation (deals.md §3); errors are toasts. */
export function useForwardMove() {
  const move = useMoveDeal();
  return (deal: DealCard) => {
    const to = deal.moves.forward;
    if (!to || deal.moves.forwardBlockedBy) return;
    move.mutate(
      { deal, request: { kind: "forward", to } },
      {
        onSuccess: () => toast.success(`Moved to ${DEAL_STAGE[to].label}`),
        onError: (error) => toast.error(describeDealError(error).message),
      },
    );
  };
}

/**
 * The keyboard way to move a card (the board's drag and drop has the same
 * moves): forward, one step back, lost, or reopen.
 */
export function DealMoveMenu({
  deal,
  onAction,
}: {
  deal: DealCard;
  onAction: (action: StageAction) => void;
}) {
  const forward = useForwardMove();
  const { moves } = deal;
  if (!hasMoves(deal)) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={`Move ${deal.property.title} to…`}
          />
        }
      >
        <ArrowRightLeft aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {moves.forward && (
          <DropdownMenuItem
            disabled={Boolean(moves.forwardBlockedBy)}
            onClick={() => forward(deal)}
          >
            <ArrowRight aria-hidden="true" />
            <span className="flex flex-col">
              Move to {DEAL_STAGE[moves.forward].label}
              {moves.forwardBlockedBy && (
                <span className="text-xs text-muted-foreground">
                  {REQUIREMENT_LABELS[moves.forwardBlockedBy] ??
                    "Requirement not met"}
                </span>
              )}
            </span>
          </DropdownMenuItem>
        )}
        {moves.back && (
          <DropdownMenuItem
            onClick={() =>
              moves.back && onAction({ kind: "back", deal, to: moves.back })
            }
          >
            <ArrowLeft aria-hidden="true" />
            Back to {DEAL_STAGE[moves.back].label}
          </DropdownMenuItem>
        )}
        {moves.canReopen && (
          <DropdownMenuItem onClick={() => onAction({ kind: "reopen", deal })}>
            <RotateCcw aria-hidden="true" />
            Reopen
          </DropdownMenuItem>
        )}
        {moves.canLose && (
          <>
            {(moves.forward ?? moves.back) && <DropdownMenuSeparator />}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onAction({ kind: "lose", deal })}
            >
              <XCircle aria-hidden="true" />
              Mark lost
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
