"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { notificationsApi } from "../api/notifications-api";

const KEY = "notifications";
/** notifications.md §3: without the live connection, check every minute. */
const FALLBACK_POLL_MS = 60_000;
const BELL_SIZE = 10;
const PAGE_SIZE = 20;

/**
 * One live connection per tab (notifications.md §3, messages.md §4). The server only says
 * "something changed"; the lists are then refetched over HTTP. While the
 * connection is down, `live` is false and the queries poll instead.
 */
export function useNotificationsLive(enabled: boolean): boolean {
  const queryClient = useQueryClient();
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    // Same origin: the web app forwards /api, and the sign-in cookie goes along.
    // No trailing slash: next.config.ts adds it on the way to the API.
    const socket = io({
      path: "/api/socket.io",
      addTrailingSlash: false,
      withCredentials: true,
    });
    socket.on("connect", () => setLive(true));
    socket.on("disconnect", () => setLive(false));
    socket.on("notifications:changed", () => {
      void queryClient.invalidateQueries({ queryKey: [KEY] });
    });
    // messages.md §4: the same connection says when a conversation changed.
    socket.on("messages:changed", () => {
      void queryClient.invalidateQueries({ queryKey: ["messages"] });
    });
    // ADR 0011: an assistant turn finished or a card was answered.
    socket.on("assistant:changed", () => {
      void queryClient.invalidateQueries({ queryKey: ["assistant"] });
    });
    return () => {
      socket.disconnect();
    };
  }, [enabled, queryClient]);
  return live;
}

export function useUnreadCount(enabled: boolean, live: boolean) {
  return useQuery({
    queryKey: [KEY, "unread-count"],
    queryFn: notificationsApi.unreadCount,
    enabled,
    refetchInterval: live ? false : FALLBACK_POLL_MS,
    select: (data) => data.count,
  });
}

/** The latest few, for the bell. */
export function useLatestNotifications(enabled: boolean, live: boolean) {
  return useQuery({
    queryKey: [KEY, "latest"],
    queryFn: () =>
      notificationsApi.page({ unread: false, after: null, limit: BELL_SIZE }),
    enabled,
    refetchInterval: live ? false : FALLBACK_POLL_MS,
  });
}

/** The full list, newest first, 20 at a time (§4). */
export function useNotificationList(unread: boolean) {
  return useInfiniteQuery({
    queryKey: [KEY, "list", unread],
    queryFn: ({ pageParam }) =>
      notificationsApi.page({ unread, after: pageParam, limit: PAGE_SIZE }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}
