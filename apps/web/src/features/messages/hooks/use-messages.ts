"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { messagesApi, type PortalRecordKind } from "../api/messages-api";

/** Refetched when the socket says "messages:changed" (messages.md §4). */
export const MESSAGES_KEY = "messages";
/** Without the live connection, check every minute. */
const FALLBACK_POLL_MS = 60_000;

export function useConversations(search: string) {
  return useQuery({
    queryKey: [MESSAGES_KEY, "conversations", search],
    queryFn: () => messagesApi.conversations(search),
    refetchInterval: FALLBACK_POLL_MS,
  });
}

export function useUnreadMessages(enabled = true) {
  return useQuery({
    queryKey: [MESSAGES_KEY, "unread-count"],
    queryFn: messagesApi.unreadCount,
    enabled,
    refetchInterval: FALLBACK_POLL_MS,
    select: (data) => data.count,
  });
}

/** A thread, newest page first; older pages load on demand. */
export function useThread(conversationId: string | null) {
  return useInfiniteQuery({
    queryKey: [MESSAGES_KEY, "thread", conversationId],
    queryFn: ({ pageParam }) =>
      messagesApi.messages(conversationId ?? "", pageParam),
    enabled: conversationId !== null,
    initialPageParam: null as string | null,
    getNextPageParam: (page) =>
      page.hasMore ? (page.items.at(-1)?.id ?? null) : null,
    refetchInterval: FALLBACK_POLL_MS,
  });
}

function useMessagesWrite<Input, Output>(
  write: (input: Input) => Promise<Output>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [MESSAGES_KEY] }),
  });
}

export const useOpenConversation = () => useMessagesWrite(messagesApi.open);

export const useSendMessage = () =>
  useMessagesWrite((input: { conversationId: string; body: string }) =>
    messagesApi.send(input.conversationId, input.body),
  );

export const useMarkRead = () => useMessagesWrite(messagesApi.markRead);

export const useDeleteMessage = () =>
  useMessagesWrite(messagesApi.deleteMessage);

export function usePortalLogin(kind: PortalRecordKind, id: string) {
  return useQuery({
    queryKey: ["portal-login", kind, id],
    queryFn: () => messagesApi.portalLogin(kind, id),
  });
}

export function usePortalLoginWrite(kind: PortalRecordKind, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: "link" | "unlink") =>
      action === "link"
        ? messagesApi.linkPortalLogin(kind, id)
        : messagesApi.unlinkPortalLogin(kind, id),
    onSuccess: (state) => {
      queryClient.setQueryData(["portal-login", kind, id], state);
      // The record page shows "Portal account" too.
      void queryClient.invalidateQueries({ queryKey: [kind] });
    },
  });
}
