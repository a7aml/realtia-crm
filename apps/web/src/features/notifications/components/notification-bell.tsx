"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CurrentUser } from "@/features/auth/types";
import { formatLogTime } from "@/lib/format";
import {
  useLatestNotifications,
  useMarkAllRead,
  useMarkRead,
  useNotificationsLive,
  useUnreadCount,
} from "../hooks/use-notifications";
import type { AppNotification } from "../types";

export const notificationsHref = (user: CurrentUser) =>
  user.role === "ADMIN"
    ? "/admin/notifications"
    : user.role === "CLIENT"
      ? "/portal/notifications"
      : "/notifications";

/** "9+" above nine (notifications.md §3). */
const badge = (count: number) => (count > 9 ? "9+" : String(count));

/** Marks it read, then opens its page (when it has one). */
export function useOpenNotification() {
  const router = useRouter();
  const markRead = useMarkRead();
  return (notification: AppNotification) => {
    if (!notification.readAt) markRead.mutate(notification.id);
    if (notification.link) router.push(notification.link);
  };
}

/** The bell in the top bar: unread count, the latest 10, mark all read. */
export function NotificationBell({ user }: { user: CurrentUser }) {
  // Staff, and clients in the portal (client-portal.md §4).
  const hasBell =
    user.role === "ADMIN" || user.role === "AGENT" || user.role === "CLIENT";
  const live = useNotificationsLive(hasBell);
  const unread = useUnreadCount(hasBell, live);
  const latest = useLatestNotifications(hasBell, live);
  const markAll = useMarkAllRead();
  const open = useOpenNotification();
  if (!hasBell) return null;
  const count = unread.data ?? 0;
  const items = latest.data?.items ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={
              count > 0 ? `Notifications, ${count} unread` : "Notifications"
            }
          />
        }
      >
        <Bell aria-hidden="true" />
        {count > 0 && (
          <span
            className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-primary-foreground tabular-nums"
            aria-hidden="true"
          >
            {badge(count)}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <DropdownMenuLabel className="p-0 text-sm font-medium text-foreground">
              Notifications
            </DropdownMenuLabel>
            {count > 0 && (
              <Button
                variant="link"
                className="h-auto p-0 text-xs"
                disabled={markAll.isPending}
                onClick={() => markAll.mutate()}
              >
                Mark all as read
              </Button>
            )}
          </div>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            {latest.isPending ? "Loading…" : "You’re all caught up."}
          </p>
        ) : (
          <DropdownMenuGroup>
            {items.map((item) => (
              <DropdownMenuItem
                key={item.id}
                className="flex items-start gap-2 py-2"
                onClick={() => open(item)}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    item.readAt ? "bg-transparent" : "bg-primary",
                  )}
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span
                    className={cn(
                      "text-sm whitespace-normal",
                      !item.readAt && "font-medium",
                    )}
                  >
                    {item.title}
                    {!item.readAt && <span className="sr-only"> (unread)</span>}
                  </span>
                  {item.body && (
                    <span className="text-xs whitespace-normal text-muted-foreground">
                      {item.body}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {formatLogTime(item.createdAt)}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href={notificationsHref(user)} />}>
          View all
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
