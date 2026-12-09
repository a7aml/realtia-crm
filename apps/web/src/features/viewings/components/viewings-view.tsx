"use client";

import { Swap } from "@/components/motion/reveal";
import { type PendingMove, RescheduleDialog } from "./reschedule-dialog";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { IconButton } from "@/components/icon-button";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import { VIEWING_STATUS, type ViewingStatus } from "@/lib/status-colors";
import { rangeTitle, step, visibleRange } from "../calendar";
import { useViewingList } from "../hooks/use-viewings";
import type { CalendarView, Viewing, ViewingsMode } from "../types";
import {
  MonthCalendar,
  TimeGridCalendar,
  ViewingAgenda,
} from "./viewing-calendars";
import { ViewingDetailSheet } from "./viewing-detail-sheet";
import { ViewingFormSheet } from "./viewing-form-sheet";

/** The most a calendar page loads at once (the API's largest page). */
const MAX_VIEWINGS = 100;
const VIEWS: { view: CalendarView; label: string }[] = [
  { view: "day", label: "Day" },
  { view: "week", label: "Week" },
  { view: "month", label: "Month" },
  { view: "list", label: "List" },
];
const STATUS_ITEMS = [
  { value: "ALL", label: "All statuses" },
  ...Object.entries(VIEWING_STATUS).map(([value, { label }]) => ({
    value,
    label,
  })),
];

function AgentFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const agents = useAgentOptions();
  return (
    <FilterSelect
      items={[{ value: "ALL", label: "All agents" }, ...(agents.data ?? [])]}
      value={value}
      label="Filter by agent"
      className="w-48"
      onChange={onChange}
    />
  );
}

/** Viewings calendar and list (viewings.md §7). */
export function ViewingsView({ mode }: { mode: ViewingsMode }) {
  const [view, setView] = useState<CalendarView>("week");
  const [focus, setFocus] = useState(() => new Date());
  const [status, setStatus] = useState("ALL");
  const [agentId, setAgentId] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [move, setMove] = useState<PendingMove | null>(null);
  // The list view shows the week around the focus day, like the week view.
  const range = visibleRange(view === "list" ? "week" : view, focus);
  const list = useViewingList({
    page: 1,
    pageSize: MAX_VIEWINGS,
    order: "asc",
    from: range.start.toISOString(),
    to: range.end.toISOString(),
    status: status === "ALL" ? undefined : (status as ViewingStatus),
    agentId: agentId === "ALL" ? undefined : agentId,
  });
  const viewings = list.data?.items ?? [];
  const selected =
    viewings.find((viewing) => viewing.id === selectedId) ?? null;
  const select = (viewing: Viewing) => setSelectedId(viewing.id);

  function renderCalendar() {
    if (list.error && !list.data)
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    if (!list.data) return <TableSkeleton label="Loading viewings" />;
    if (view === "list") {
      return viewings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No viewings this week"
          description={
            mode === "agent"
              ? "Book one for a client, or look at another week."
              : "Look at another week, or another agent."
          }
        />
      ) : (
        <ViewingAgenda viewings={viewings} onSelect={select} />
      );
    }
    const props = {
      viewings,
      focus,
      onSelect: select,
      // Drag to reschedule is for agents; admins only read (viewings.md §1).
      onMove:
        mode === "agent"
          ? (viewing: Viewing, to: Date) => setMove({ viewing, to })
          : undefined,
    };
    return view === "month" ? (
      <MonthCalendar {...props} />
    ) : (
      <TimeGridCalendar {...props} view={view} />
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Viewings</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "agent"
              ? "Your viewings, and other agents' viewings on your listings (dashed)."
              : "Every agent's viewings. Read only."}
          </p>
        </div>
        {mode === "agent" && (
          <Button onClick={() => setBooking(true)}>
            <Plus aria-hidden="true" />
            Book viewing
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <IconButton
            icon={ChevronLeft}
            label="Previous"
            variant="outline"
            onClick={() => setFocus(step(view, focus, -1))}
          />
          <Button variant="outline" onClick={() => setFocus(new Date())}>
            Today
          </Button>
          <IconButton
            icon={ChevronRight}
            label="Next"
            variant="outline"
            onClick={() => setFocus(step(view, focus, 1))}
          />
        </div>
        <h2 className="min-w-48 text-base font-semibold" aria-live="polite">
          {rangeTitle(view === "list" ? "week" : view, focus)}
        </h2>
        <div
          className="flex rounded-lg border p-0.5"
          role="group"
          aria-label="Calendar view"
        >
          {VIEWS.map((option) => (
            <Button
              key={option.view}
              variant="ghost"
              aria-pressed={view === option.view}
              className={cn(view === option.view && "bg-muted")}
              onClick={() => setView(option.view)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <FilterSelect
          items={STATUS_ITEMS}
          value={status}
          label="Filter by status"
          onChange={setStatus}
        />
        {mode === "admin" && (
          <AgentFilter value={agentId} onChange={setAgentId} />
        )}
      </div>
      {list.data && list.data.total > MAX_VIEWINGS && (
        <p className="text-sm text-muted-foreground">
          Showing the first {MAX_VIEWINGS} of {list.data.total} viewings. Pick a
          shorter view to see them all.
        </p>
      )}
      <div className={cn(list.isPlaceholderData && "opacity-60")}>
        <Swap stateKey={view}>{renderCalendar()}</Swap>
      </div>
      <ViewingDetailSheet
        viewing={selected}
        mode={mode}
        onOpenChange={(open) => !open && setSelectedId(null)}
      />
      {mode === "agent" && (
        <ViewingFormSheet open={booking} onOpenChange={setBooking} />
      )}
      {mode === "agent" && (
        <RescheduleDialog move={move} onClose={() => setMove(null)} />
      )}
    </div>
  );
}
