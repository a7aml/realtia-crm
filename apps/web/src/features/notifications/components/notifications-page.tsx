"use client";

import { MotionList, MotionListItem } from "@/components/motion/reveal";
import { BellOff } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { formatLogTime } from "@/lib/format";
import {
  useMarkAllRead,
  useNotificationList,
} from "../hooks/use-notifications";
import { useOpenNotification } from "./notification-bell";

/** Every notification, newest first (notifications.md §4). */
export function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useNotificationList(unreadOnly);
  const markAll = useMarkAllRead();
  const open = useOpenNotification();
  const items = list.data?.pages.flatMap((page) => page.items);

  let body: React.ReactNode;
  if (list.error && !items) {
    body = (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  } else if (!items) {
    body = <TableSkeleton label="Loading notifications" />;
  } else if (items.length === 0) {
    body = (
      <EmptyState
        icon={BellOff}
        title={unreadOnly ? "No unread notifications" : "No notifications yet"}
        description="You’ll hear here about viewings and offers on your listings, reassigned work, contracts, commissions and exports."
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <MotionList className="divide-y rounded-lg border bg-card">
          {items.map((item) => (
            <MotionListItem key={item.id}>
              <button
                type="button"
                className="flex w-full items-start gap-3 p-4 text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                onClick={() => open(item)}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full transition-colors duration-(--motion-base)",
                    item.readAt ? "bg-transparent" : "bg-primary",
                  )}
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-col gap-1">
                  <span
                    className={cn("text-sm", !item.readAt && "font-medium")}
                  >
                    {item.title}
                    {!item.readAt && <span className="sr-only"> (unread)</span>}
                  </span>
                  {item.body && (
                    <span className="text-sm text-muted-foreground">
                      {item.body}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {formatLogTime(item.createdAt)}
                  </span>
                </span>
              </button>
            </MotionListItem>
          ))}
        </MotionList>
        {list.hasNextPage && (
          <div>
            <Button
              variant="outline"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Read notifications are removed after 90 days.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          Mark all as read
        </Button>
      </div>
      <div className="flex gap-2" role="group" aria-label="Show">
        {[
          { value: false, label: "All" },
          { value: true, label: "Unread" },
        ].map((option) => (
          <Button
            key={option.label}
            variant={unreadOnly === option.value ? "default" : "outline"}
            aria-pressed={unreadOnly === option.value}
            onClick={() => setUnreadOnly(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <div aria-live="polite" aria-busy={list.isFetching}>
        {body}
      </div>
    </div>
  );
}
