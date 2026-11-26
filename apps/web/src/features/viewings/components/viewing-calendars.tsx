"use client";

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

interface CalendarProps {
  viewings: Viewing[];
  focus: Date;
  onSelect: (viewing: Viewing) => void;
}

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
}: {
  viewing: Viewing;
  onSelect: (viewing: Viewing) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const status = VIEWING_STATUS[viewing.status];
  const isFaded =
    viewing.status === "CANCELLED" || viewing.status === "NO_SHOW";
  return (
    <button
      type="button"
      style={style}
      onClick={() => onSelect(viewing)}
      aria-label={`${formatTime(viewing.scheduledAt)} ${label(viewing)}, ${status.label}`}
      className={cn(
        "flex w-full min-w-0 items-start gap-1.5 overflow-hidden rounded-md border bg-card px-2 py-1 text-left text-xs outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        !viewing.isMine && "border-dashed",
        isFaded && "text-muted-foreground line-through",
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

export function MonthCalendar({ viewings, focus, onSelect }: CalendarProps) {
  const { start, end } = visibleRange("month", focus);
  const today = new Date();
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
          return (
            <div
              key={day.toISOString()}
              className={cn(
                "flex min-h-28 flex-col gap-1 border-b border-l p-1.5 first:border-l-0 [&:nth-child(7n+1)]:border-l-0",
                !inMonth && "bg-muted/40",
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
  view,
}: CalendarProps & { view: "day" | "week" }) {
  const { start, end } = visibleRange(view, focus);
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
                  />
                );
              })}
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
