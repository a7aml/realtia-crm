"use client";

import { MotionList } from "@/components/motion/reveal";
import { History, Plus } from "lucide-react";
import { useId, useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import type { RecordType } from "@/features/documents/types";
import { ApiError } from "@/lib/api-error";
import { useActivityList } from "../hooks/use-activities";
import { ACTIVITY_LABELS, type ActivityType } from "../types";
import { ActivityFormSheet } from "./activity-form-sheet";
import { ActivityItem } from "./activity-item";

const TYPE_ITEMS = [
  { value: "ALL", label: "All types" },
  ...Object.entries(ACTIVITY_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];

/**
 * The Activity section of a client, owner, property or deal page
 * (activities.md §3). Only the record's agent and admins see it.
 */
export function RecordActivities({
  recordType,
  recordId,
  recordLabel,
}: {
  recordType: RecordType;
  recordId: string;
  recordLabel: string;
}) {
  const headingId = useId();
  const [type, setType] = useState<ActivityType | "ALL">("ALL");
  const [logging, setLogging] = useState(false);
  const list = useActivityList({
    record: { type: recordType, id: recordId },
    type,
  });
  const first = list.data?.pages[0];
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  // Another agent's record (a shared listing): its activities are not ours.
  if (list.error instanceof ApiError && list.error.status === 404) {
    return null;
  }

  let body: React.ReactNode;
  if (list.error && !list.data) {
    body = (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  } else if (!first) {
    body = <TableSkeleton label="Loading activity" />;
  } else if (items.length === 0) {
    body = (
      <EmptyState
        icon={History}
        title={type === "ALL" ? "No activity yet" : "Nothing of this type"}
        description={
          first.canLog
            ? "Log calls, emails, meetings and notes to keep the history in one place."
            : "Calls, emails, meetings and notes logged on this record appear here."
        }
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-3">
        <MotionList className="divide-y rounded-lg border bg-card">
          {items.map((activity) => (
            <ActivityItem key={activity.id} activity={activity} />
          ))}
        </MotionList>
        {list.hasNextPage && (
          <div>
            <Button
              variant="outline"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? "Loading…" : "Show more"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="text-lg font-semibold">
          Activity
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            items={TYPE_ITEMS}
            value={type}
            label="Filter activity by type"
            className="w-36"
            onChange={(next) => setType(next as ActivityType | "ALL")}
          />
          {first?.canLog && (
            <Button variant="outline" onClick={() => setLogging(true)}>
              <Plus aria-hidden="true" />
              Log activity
            </Button>
          )}
        </div>
      </div>
      <div aria-live="polite" aria-busy={list.isFetching}>
        {body}
      </div>
      {first?.canLog && (
        <ActivityFormSheet
          open={logging}
          onOpenChange={setLogging}
          record={{ type: recordType, id: recordId, label: recordLabel }}
        />
      )}
    </section>
  );
}
