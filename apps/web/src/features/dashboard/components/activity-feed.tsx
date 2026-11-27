"use client";

import type { LucideIcon } from "lucide-react";
import {
  History,
  Mail,
  MessageCircle,
  MessageSquare,
  NotebookPen,
  Phone,
  Smartphone,
  Users,
} from "lucide-react";
import { EmptyState, SectionError } from "@/components/data-states";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeDateTime } from "@/lib/format";
import { useRecentActivity } from "../hooks/use-dashboard-data";
import type { ActivityItem, ActivityKind } from "../types";

const ACTIVITY_ICONS: Record<ActivityKind, LucideIcon> = {
  CALL: Phone,
  EMAIL: Mail,
  MEETING: Users,
  NOTE: NotebookPen,
  MESSAGE: MessageSquare,
  WHATSAPP: MessageCircle,
  SMS: Smartphone,
};

function ActivityRow({ item }: { item: ActivityItem }) {
  const Icon = ACTIVITY_ICONS[item.kind];
  return (
    <li className="flex gap-3 border-t py-4 first:border-t-0">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm font-medium">
            {item.title}
            {item.record && ` · ${item.record}`}
          </span>
          <time
            dateTime={item.occurredAt}
            className="text-xs text-muted-foreground tabular-nums"
          >
            {formatRelativeDateTime(item.occurredAt)}
          </time>
        </div>
        {item.description && (
          <p className="text-sm text-muted-foreground">{item.description}</p>
        )}
      </div>
    </li>
  );
}

function ActivityBody() {
  const { data, error, refetch } = useRecentActivity();
  if (error)
    return <SectionError error={error} onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <div
        className="flex flex-col gap-4"
        aria-busy="true"
        aria-label="Loading activity"
      >
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-14 w-full" />
        ))}
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No recent activity"
        description="Calls, emails, meetings and notes you log appear here."
      />
    );
  }
  return (
    <ul>
      {data.map((item) => (
        <ActivityRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function ActivityFeed() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>
          Calls, emails, meetings and notes you logged.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ActivityBody />
      </CardContent>
    </Card>
  );
}
