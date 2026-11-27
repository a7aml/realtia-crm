"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type DragEvent, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import {
  DEAL_STAGE,
  type DealStage,
  TONE_DOT_CLASSES,
} from "@/lib/status-colors";
import {
  type BoardColumn,
  DEALS_BASE_PATH,
  type DealCard,
  type DealsMode,
  LOST_REASON_LABELS,
  OPEN_STAGES,
  personName,
} from "../types";
import { DealMoveMenu, hasMoves, useForwardMove } from "./deal-move-menu";
import type { StageAction } from "./deal-stage-dialogs";

// Lanes are flat tinted columns (no border, no shadow); only deals are cards.
// Lane radius 12px with 8px padding, so cards use the 4px radius (rules §6).
const LANE = "flex shrink-0 flex-col gap-2 rounded-lg bg-muted p-2";
const DRAG_TYPE = "application/x-realtia-deal";

type DropKind = "forward" | "back" | "lose";

/** What dropping `deal` on `stage` means, or null when it may not land there. */
function dropKind(deal: DealCard, stage: DealStage): DropKind | null {
  const { moves } = deal;
  if (stage === moves.forward && !moves.forwardBlockedBy) return "forward";
  if (stage === moves.back) return "back";
  if (stage === "LOST" && moves.canLose) return "lose";
  return null;
}

function BoardCard({
  deal,
  mode,
  showAgent,
  onAction,
  onDragStart,
  onDragEnd,
}: {
  deal: DealCard;
  mode: DealsMode;
  showAgent: boolean;
  onAction: (action: StageAction) => void;
  onDragStart: (deal: DealCard) => void;
  onDragEnd: () => void;
}) {
  const draggable = hasMoves(deal) && deal.stage !== "LOST";
  return (
    <li
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, deal.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart(deal);
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-sm border bg-card p-3",
        draggable && "cursor-grab active:cursor-grabbing",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <Link
          href={`${DEALS_BASE_PATH[mode]}/${deal.id}`}
          className="min-w-0 truncate rounded-sm text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          title={deal.property.title}
        >
          {deal.property.title}
        </Link>
        <DealMoveMenu deal={deal} onAction={onAction} />
      </div>
      <span className="truncate text-xs text-muted-foreground">
        {personName(deal.client)}
        {showAgent && ` · ${personName(deal.agent)}`}
      </span>
      <span className="text-sm font-semibold tabular-nums">
        {deal.value ? formatMoney(deal.value) : "No value yet"}
      </span>
      <span className="truncate text-xs text-muted-foreground">
        {deal.stage === "LOST" && deal.lostReason
          ? LOST_REASON_LABELS[deal.lostReason]
          : (deal.nextStep ?? "No next step planned")}
      </span>
    </li>
  );
}

function LaneHeader({
  column,
  collapsible,
}: {
  column: BoardColumn;
  collapsible?: { open: boolean; toggle: () => void };
}) {
  const { label, tone } = DEAL_STAGE[column.stage];
  const name = (
    <span className="flex items-center gap-2 text-sm font-medium">
      <span
        className={cn("size-2 rounded-full", TONE_DOT_CLASSES[tone])}
        aria-hidden="true"
      />
      {label}
    </span>
  );
  return (
    <header className="flex items-center justify-between gap-2 px-1 py-1">
      {collapsible ? (
        <button
          type="button"
          onClick={collapsible.toggle}
          aria-expanded={collapsible.open}
          className="flex items-center gap-1 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {collapsible.open ? (
            <ChevronDown className="size-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-4" aria-hidden="true" />
          )}
          {name}
        </button>
      ) : (
        name
      )}
      <span className="text-xs text-muted-foreground tabular-nums">
        {column.count} · {formatMoney(column.total, { compact: true })}
      </span>
    </header>
  );
}

interface DealBoardProps {
  columns: BoardColumn[];
  mode: DealsMode;
  showAgent: boolean;
  onAction: (action: StageAction) => void;
  /** Opens the list on one stage (columns load their newest deals only). */
  onShowStage: (stage: DealStage) => void;
}

/**
 * The pipeline board (deals.md §5): open stages as lanes, WON and LOST
 * collapsed. Drag a card to the next or previous lane, or onto LOST; the
 * same moves are in each card's "Move to…" menu for the keyboard.
 */
export function DealBoard({
  columns,
  mode,
  showAgent,
  onAction,
  onShowStage,
}: DealBoardProps) {
  const [dragged, setDragged] = useState<DealCard | null>(null);
  const [over, setOver] = useState<DealStage | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const forward = useForwardMove();

  function drop(stage: DealStage) {
    const deal = dragged;
    setDragged(null);
    setOver(null);
    if (!deal) return;
    const kind = dropKind(deal, stage);
    if (kind === "forward") forward(deal);
    if (kind === "back") onAction({ kind: "back", deal, to: stage });
    if (kind === "lose") onAction({ kind: "lose", deal });
  }

  function dropHandlers(stage: DealStage) {
    const allowed = dragged !== null && dropKind(dragged, stage) !== null;
    return {
      onDragOver: (event: DragEvent) => {
        if (!allowed) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setOver(stage);
      },
      onDragLeave: () =>
        setOver((current) => (current === stage ? null : current)),
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        drop(stage);
      },
      className: cn(
        allowed && "outline-2 outline-dashed outline-ring/60",
        over === stage && "bg-accent",
      ),
    };
  }

  function lane(column: BoardColumn, isClosed: boolean) {
    const { className, ...handlers } = dropHandlers(column.stage);
    const isOpen = !isClosed || Boolean(expanded[column.stage]);
    return (
      <section
        key={column.stage}
        aria-label={`${DEAL_STAGE[column.stage].label}: ${column.count} deals`}
        {...handlers}
        className={cn(
          LANE,
          isOpen ? "w-64 xl:w-auto xl:min-w-56 xl:flex-1 xl:basis-0" : "w-44",
          className,
        )}
      >
        <LaneHeader
          column={column}
          collapsible={
            isClosed
              ? {
                  open: isOpen,
                  toggle: () =>
                    setExpanded((current) => ({
                      ...current,
                      [column.stage]: !current[column.stage],
                    })),
                }
              : undefined
          }
        />
        {isOpen &&
          (column.deals.length === 0 ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">No deals</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {column.deals.map((deal) => (
                <BoardCard
                  key={deal.id}
                  deal={deal}
                  mode={mode}
                  showAgent={showAgent}
                  onAction={onAction}
                  onDragStart={setDragged}
                  onDragEnd={() => {
                    setDragged(null);
                    setOver(null);
                  }}
                />
              ))}
            </ul>
          ))}
        {isOpen && column.count > column.deals.length && (
          <Button
            variant="ghost"
            className="justify-start text-primary"
            onClick={() => onShowStage(column.stage)}
          >
            See all {column.count} in the list
          </Button>
        )}
      </section>
    );
  }

  return (
    // Scrolls inside its own container on small screens (no page scroll).
    <div
      className="-mx-1 overflow-x-auto px-1 pb-2"
      tabIndex={0}
      aria-label="Deal stages"
    >
      <div className="flex items-start gap-3">
        {columns
          .filter((column) => OPEN_STAGES.includes(column.stage))
          .map((column) => lane(column, false))}
        {columns
          .filter((column) => !OPEN_STAGES.includes(column.stage))
          .map((column) => lane(column, true))}
      </div>
    </div>
  );
}
