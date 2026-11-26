"use client";

import { CalendarDays, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewingList } from "../hooks/use-viewings";
import type { ViewingsMode } from "../types";
import { ViewingAgenda } from "./viewing-calendars";
import { ViewingDetailSheet } from "./viewing-detail-sheet";
import { ViewingFormSheet } from "./viewing-form-sheet";

const SHOWN = 50;

interface RelatedViewingsProps {
  mode: ViewingsMode;
  /** Viewings of one client, or of one listing. */
  filter: { clientId: string } | { propertyId: string };
  /** False when the agent may not book here (e.g. a closed listing). */
  canBook: boolean;
}

/** The viewings section of a client or listing page, newest first. */
export function RelatedViewings({
  mode,
  filter,
  canBook,
}: RelatedViewingsProps) {
  const list = useViewingList({
    page: 1,
    pageSize: SHOWN,
    order: "desc",
    ...filter,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const viewings = list.data?.items ?? [];
  const selected =
    viewings.find((viewing) => viewing.id === selectedId) ?? null;
  const showBook = mode === "agent" && canBook;

  function body() {
    if (list.error && !list.data)
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    if (!list.data)
      return <Skeleton className="h-24 w-full" aria-label="Loading viewings" />;
    if (viewings.length === 0) {
      return (
        <EmptyState
          icon={CalendarDays}
          title="No viewings yet"
          description={
            showBook
              ? "Book the first one."
              : "Viewings booked here will be listed."
          }
        />
      );
    }
    return (
      <ViewingAgenda
        viewings={viewings}
        onSelect={(viewing) => setSelectedId(viewing.id)}
      />
    );
  }

  return (
    <section
      aria-labelledby="viewings-heading"
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="viewings-heading" className="text-lg font-semibold">
          Viewings
        </h2>
        {showBook && (
          <Button variant="outline" onClick={() => setBooking(true)}>
            <Plus aria-hidden="true" />
            Book viewing
          </Button>
        )}
      </div>
      {body()}
      {list.data && list.data.total > SHOWN && (
        <p className="text-sm text-muted-foreground">
          Showing the latest {SHOWN} of {list.data.total}.
        </p>
      )}
      <ViewingDetailSheet
        viewing={selected}
        mode={mode}
        onOpenChange={(open) => !open && setSelectedId(null)}
      />
      {showBook && (
        <ViewingFormSheet
          open={booking}
          onOpenChange={setBooking}
          defaults={filter}
        />
      )}
    </section>
  );
}
