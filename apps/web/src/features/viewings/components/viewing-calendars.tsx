"use client";

import { type DragEvent, useState } from "react";
import { cn } from "cn";
import { formatDayLong, formatTime } from "@/lib/format";
import { TONE_DOT_CLASSES, VIEWING_STATUS } from "@/lib/status-colors";
import { addDays, days, isSameDay, visibleRange } from "../calendar";
import { personName, type Viewing } from "../types";

const LOCALE = "en-SG";
const weekday = new Intl.DateTimeFormat(LOCALE, { weekday: "short" });
const dayNumber = new Intl.DateTimeFormat(LOCALE, { day: "numeric" });
const hourLabel = new Intl.DateTimeFormat(LOCALE, {
  hour: "numeric",
  hour12: true,
});

/** Working hours shown in day and week views. */
const FIRST_HOUR = 7;
const LAST_HOUR = 22;
const HOUR_HEIGHT_PX = 56;
const MAX_IN_MONTH_CELL = 3;
const DRAG_TYPE = "application/x-realtia-viewing";
/** Dropped times snap to the quarter hour. */
const SNAP_MINUTES = 15;

interface CalendarProps {
  viewings: Viewing[];
  focus: Date;
  onSelect: (viewing: Viewing) => void;
  /**
   * Drag to reschedule: called when a viewing is dropped on a new time.
   * Only viewings the agent may reschedule can be dragged; the caller
   * confirms before saving. The detail panel's Reschedule button is the
   * keyboard way to do the same.
   */
  onMove?: (viewing: Viewing, to: Date) => void;
}

interface ChipDrag {
  isDragging: boolean;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}

/** The viewing in hand, and how far down the chip it was grabbed. */
interface Dragging {
  viewing: Viewing;
  grabOffset: number;
}

function useViewingDrag(onMove: CalendarProps["onMove"]) {
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const chipDrag = (viewing: Viewing): ChipDrag | undefined =>
    onMove && viewing.canReschedule
      ? {
          isDragging: dragging?.viewing.id === viewing.id,
          onDragStart: (event) => {
            event.dataTransfer.setData(DRAG_TYPE, viewing.id);
            event.dataTransfer.effectAllowed = "move";
            setDragging({
              viewing,
              grabOffset:
                event.clientY - event.currentTarget.getBoundingClientRect().top,
            });
          },
          onDragEnd: () => setDragging(null),
        }
      : undefined;
  /** Hands the drop to the caller if it is a real move into the future. */
  const drop = (to: Date | null) => {
    const current = dragging;
    setDragging(null);
    if (current && to && onMove && isNewFutureTime(current.viewing, to)) {
      onMove(current.viewing, to);
    }
  };
  return { dragging, chipDrag, drop };
}

function isNewFutureTime(viewing: Viewing, to: Date): boolean {
  return (
    to.getTime() > Date.now() &&
    to.getTime() !== new Date(viewing.scheduledAt).getTime()
  );
}

/** `day` at the time of day of `time`. */
function atTimeOf(day: Date, time: Date): Date {
  const date = new Date(day);
  date.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return date;
}

/** Leaving an element for one of its own children is not leaving it. */
const leftFor = (event: DragEvent<HTMLElement>) =>
  !event.currentTarget.contains(event.relatedTarget as Node | null);

function label(viewing: Viewing): string {
  const who = viewing.client
    ? personName(viewing.client)
    : `Booked by ${personName(viewing.agent)}`;
  return `${viewing.property.title} · ${who}`;
}

/** One viewing as a compact, keyboard-reachable button. */
function ViewingChip({
  viewing,
  onSelect,
  className,
  style,
  drag,
}: {
  viewing: Viewing;
  onSelect: (viewing: Viewing) => void;
  className?: string;
  style?: React.CSSProperties;
  drag?: ChipDrag;
}) {
  const status = VIEWING_STATUS[viewing.status];
  const isFaded =
    viewing.status === "CANCELLED" || viewing.status === "NO_SHOW";
  return (
    <button
      type="button"
      style={style}
      draggable={drag !== undefined}
      onDragStart={drag?.onDragStart}
      onDragEnd={drag?.onDragEnd}
      onClick={() => onSelect(viewing)}
      aria-label={`${formatTime(viewing.scheduledAt)} ${label(viewing)}, ${status.label}`}
      className={cn(
        "flex w-full min-w-0 items-start gap-1.5 overflow-hidden rounded-md border bg-card px-2 py-1 text-left text-xs outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        !viewing.isMine && "border-dashed",
        isFaded && "text-muted-foreground line-through",
        drag && "cursor-grab active:cursor-grabbing",
        // Dims while dragged so the drop target stands out.
        "transition-opacity duration-(--motion-fast)",
        drag?.isDragging && "opacity-50",
        className,
      )}
    >
      <span
        className={cn(
          "mt-1 size-2 shrink-0 rounded-full",
          TONE_DOT_CLASSES[status.tone],
        )}
        aria-hidden="true"
      />
      <span className="min-w-0 truncate">
        <span className="font-medium tabular-nums">
          {formatTime(viewing.scheduledAt)}
        </span>{" "}
        <span>{label(viewing)}</span>
      </span>
    </button>
  );
}

export function MonthCalendar({
  viewings,
  focus,
  onSelect,
  onMove,
}: CalendarProps) {
  const { start, end } = visibleRange("month", focus);
  const today = new Date();
  const { dragging, chipDrag, drop } = useViewingDrag(onMove);
  const [over, setOver] = useState<string | null>(null);
  // Dropped on a day, a viewing keeps its time of day.
  const target = (day: Date) =>
    dragging ? atTimeOf(day, new Date(dragging.viewing.scheduledAt)) : null;
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <div className="grid min-w-[44rem] grid-cols-7">
        {days(start, addDays(start, 7)).map((day) => (
          <div
            key={day.toISOString()}
            className="border-b px-2 py-2 text-xs font-medium text-muted-foreground"
          >
            {weekday.format(day)}
          </div>
        ))}
        {days(start, end).map((day) => {
          const items = viewings.filter((viewing) =>
            isSameDay(new Date(viewing.scheduledAt), day),
          );
          const inMonth = day.getMonth() === focus.getMonth();
          const key = day.toISOString();
          const to = target(day);
          const canDrop =
            dragging !== null &&
            to !== null &&
            isNewFutureTime(dragging.viewing, to);
          return (
            <div
              key={key}
              onDragOver={(event) => {
                if (!canDrop) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setOver(key);
              }}
              onDragLeave={(event) => {
                if (leftFor(event)) setOver((c) => (c === key ? null : c));
              }}
              onDrop={(event) => {
                event.preventDefault();
                setOver(null);
                drop(to);
              }}
              className={cn(
                "flex min-h-28 flex-col gap-1 border-b border-l p-1.5 transition-colors duration-(--motion-fast) first:border-l-0 [&:nth-child(7n+1)]:border-l-0",
                !inMonth && "bg-muted/40",
                over === key && "bg-primary-soft",
              )}
            >
              <span
                className={cn(
                  "text-xs tabular-nums",
                  isSameDay(day, today)
                    ? "font-semibold text-primary"
                    : "text-muted-foreground",
                )}
              >
                {dayNumber.format(day)}
              </span>
              {items.slice(0, MAX_IN_MONTH_CELL).map((viewing) => (
                <ViewingChip
                  key={viewing.id}
                  viewing={viewing}
                  onSelect={onSelect}
                  drag={chipDrag(viewing)}
                />
              ))}
              {items.length > MAX_IN_MONTH_CELL && (
                <span className="text-xs text-muted-foreground">
                  +{items.length - MAX_IN_MONTH_CELL} more
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Day and week: viewings placed by time; outside working hours sit at the edges. */
export function TimeGridCalendar({
  viewings,
  focus,
  onSelect,
  onMove,
  view,
}: CalendarProps & { view: "day" | "week" }) {
  const { start, end } = visibleRange(view, focus);
  const { dragging, chipDrag, drop } = useViewingDrag(onMove);
  // The snapped time under the pointer while dragging, per day column.
  const [over, setOver] = useState<{ day: string; at: Date } | null>(null);
  /** The quarter hour under the pointer, where the chip's top would land. */
  const slotAt = (event: DragEvent<HTMLElement>, day: Date): Date => {
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top - (dragging?.grabOffset ?? 0);
    const raw = FIRST_HOUR * 60 + (y / HOUR_HEIGHT_PX) * 60;
    const minutes = Math.min(
      Math.max(Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES, FIRST_HOUR * 60),
      LAST_HOUR * 60 - SNAP_MINUTES,
    );
    const at = new Date(day);
    at.setHours(0, minutes, 0, 0);
    return at;
  };
  const hours = Array.from(
    { length: LAST_HOUR - FIRST_HOUR },
    (_, index) => FIRST_HOUR + index,
  );
  const columns = days(start, end);
  const today = new Date();
  const top = (date: Date) => {
    const hour = Math.min(
      Math.max(date.getHours() + date.getMinutes() / 60, FIRST_HOUR),
      LAST_HOUR - 0.5,
    );
    return (hour - FIRST_HOUR) * HOUR_HEIGHT_PX;
  };
  return (
    <div className="max-h-[70vh] overflow-auto rounded-lg border bg-card">
      <div
        className={cn(
          "grid",
          view === "week"
            ? "min-w-[52rem] grid-cols-[4rem_repeat(7,1fr)]"
            : "grid-cols-[4rem_1fr]",
        )}
      >
        <div className="sticky top-0 z-10 border-b bg-card" />
        {columns.map((day) => (
          <div
            key={day.toISOString()}
            className={cn(
              "sticky top-0 z-10 border-b border-l bg-card px-2 py-2 text-xs font-medium",
              isSameDay(day, today) ? "text-primary" : "text-muted-foreground",
            )}
          >
            {view === "week"
              ? `${weekday.format(day)} ${dayNumber.format(day)}`
              : formatDayLong(day)}
          </div>
        ))}
        <div
          className="relative"
          style={{ height: hours.length * HOUR_HEIGHT_PX }}
        >
          {hours.map((hour) => (
            <span
              key={hour}
              className={cn(
                "absolute right-2 text-xs text-muted-foreground tabular-nums",
                // The first label sits inside the grid, not under the header.
                hour > FIRST_HOUR && "-translate-y-2",
              )}
              style={{ top: (hour - FIRST_HOUR) * HOUR_HEIGHT_PX }}
            >
              {hourLabel.format(new Date(2026, 0, 1, hour))}
            </span>
          ))}
        </div>
        {columns.map((day) => (
          <div
            key={day.toISOString()}
            className="relative border-l"
            style={{ height: hours.length * HOUR_HEIGHT_PX }}
            onDragOver={(event) => {
              if (!dragging) return;
              const at = slotAt(event, day);
              if (!isNewFutureTime(dragging.viewing, at)) {
                setOver(null);
                return;
              }
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (over?.at.getTime() !== at.getTime()) {
                setOver({ day: day.toISOString(), at });
              }
            }}
            onDragLeave={(event) => {
              if (leftFor(event)) setOver(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              const at = over?.day === day.toISOString() ? over.at : null;
              setOver(null);
              drop(at);
            }}
          >
            {hours.map((hour) => (
              <div
                key={hour}
                className="absolute inset-x-0 border-t border-dashed"
                style={{ top: (hour - FIRST_HOUR) * HOUR_HEIGHT_PX }}
              />
            ))}
            {viewings
              .filter((viewing) =>
                isSameDay(new Date(viewing.scheduledAt), day),
              )
              .map((viewing) => {
                const startAt = new Date(viewing.scheduledAt);
                const height = Math.max(
                  (viewing.durationMinutes / 60) * HOUR_HEIGHT_PX,
                  28,
                );
                return (
                  <ViewingChip
                    key={viewing.id}
                    viewing={viewing}
                    onSelect={onSelect}
                    className="absolute inset-x-1 w-auto"
                    style={{ top: top(startAt), height }}
                    drag={chipDrag(viewing)}
                  />
                );
              })}
            {dragging && over?.day === day.toISOString() && (
              // Where the viewing would land, with its new start time.
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-1 z-20 animate-in rounded-md border-2 border-dashed border-primary bg-primary-soft/80 px-2 py-1 text-xs font-medium text-primary tabular-nums duration-(--motion-fast) ease-enter fade-in-0"
                style={{
                  top: top(over.at),
                  height: Math.max(
                    (dragging.viewing.durationMinutes / 60) * HOUR_HEIGHT_PX,
                    28,
                  ),
                }}
              >
                {formatTime(over.at.toISOString())}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Viewings grouped by day: the list view, and the lists on detail pages. */
export function ViewingAgenda({
  viewings,
  onSelect,
}: {
  viewings: Viewing[];
  onSelect: (viewing: Viewing) => void;
}) {
  const groups = new Map<string, Viewing[]>();
  for (const viewing of viewings) {
    const key = new Date(viewing.scheduledAt).toDateString();
    groups.set(key, [...(groups.get(key) ?? []), viewing]);
  }
  return (
    <ol className="flex flex-col gap-6">
      {[...groups.entries()].map(([key, items]) => (
        <li key={key} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">
            {formatDayLong(new Date(key))}
          </h3>
          <ul className="flex flex-col gap-2">
            {items.map((viewing) => (
              <li key={viewing.id}>
                <ViewingChip
                  viewing={viewing}
                  onSelect={onSelect}
                  className="py-2 text-sm"
                />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
