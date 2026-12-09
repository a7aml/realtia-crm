"use client";

import { BedDouble, CalendarX, Plus, Ruler, Tag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { MotionList, MotionListItem } from "@/components/motion/reveal";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAreaSqft, formatMoney, formatTime } from "@/lib/format";
import { VIEWING_STATUS } from "@/lib/status-colors";
import { useTodayViewings } from "../hooks/use-dashboard-data";
import { ViewingFormSheet } from "@/features/viewings/components/viewing-form-sheet";
import type { TodayViewing } from "../types";

function ViewingRow({ viewing }: { viewing: TodayViewing }) {
  const status = VIEWING_STATUS[viewing.status];
  return (
    <MotionListItem className="border-t first:border-t-0">
      <div className="grid gap-3 py-4 sm:grid-cols-[6rem_1fr_auto]">
        <div className="flex gap-2 sm:flex-col sm:gap-0">
          <span className="text-sm font-medium tabular-nums">
            {formatTime(viewing.startsAt)}
          </span>
          {viewing.district && (
            <span className="text-xs text-muted-foreground">
              {viewing.district}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{viewing.propertyTitle}</span>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </div>
          <span className="text-sm text-muted-foreground">
            {viewing.clientName}
            {viewing.clientNote && ` · ${viewing.clientNote}`}
          </span>
          <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
            {viewing.bedrooms !== null && (
              <span className="inline-flex items-center gap-1">
                <BedDouble className="size-3.5" aria-hidden="true" />
                {viewing.bedrooms} beds
              </span>
            )}
            {viewing.sizeSqm !== null && (
              <span className="inline-flex items-center gap-1">
                <Ruler className="size-3.5" aria-hidden="true" />
                {formatAreaSqft(viewing.sizeSqm)}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Tag className="size-3.5" aria-hidden="true" />
              {formatMoney(viewing.price)}
            </span>
          </span>
        </div>
        <Button
          variant="ghost"
          className="justify-self-start text-primary sm:justify-self-end"
          render={<Link href={`/properties/${viewing.propertyId}`} />}
        >
          View listing
        </Button>
      </div>
    </MotionListItem>
  );
}

function ViewingsBody() {
  const { data, error, refetch } = useTodayViewings();
  if (error)
    return <SectionError error={error} onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <div
        className="flex flex-col gap-4 py-2"
        aria-busy="true"
        aria-label="Loading viewings"
      >
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-16 w-full" />
        ))}
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <EmptyState
        icon={CalendarX}
        title="No viewings today"
        description="Scheduled viewings for today will appear here."
      />
    );
  }
  return (
    <MotionList>
      {data.map((viewing) => (
        <ViewingRow key={viewing.id} viewing={viewing} />
      ))}
    </MotionList>
  );
}

export function TodayViewings() {
  const { data } = useTodayViewings();
  const [booking, setBooking] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Today&apos;s viewings
          {data && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {data.length} scheduled
            </span>
          )}
        </CardTitle>
        <CardAction>
          <Button variant="outline" onClick={() => setBooking(true)}>
            <Plus aria-hidden="true" />
            Schedule viewing
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ViewingsBody />
      </CardContent>
      <ViewingFormSheet open={booking} onOpenChange={setBooking} />
    </Card>
  );
}
