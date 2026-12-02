"use client";

import { MessagesSquare, Search } from "lucide-react";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { formatRelativeDateTime } from "@/lib/format";
import type { useConversations } from "../hooks/use-messages";
import type { MessagesMode } from "../types";

const ROLE_LABELS = { CLIENT: "Client", OWNER: "Owner", AGENT: "Your agent" };

/** The left pane: conversations, latest first, unread marked (§3). */
export function ConversationList({
  list,
  mode,
  search,
  onSearch,
  selectedId,
  onSelect,
  emptyAction,
}: {
  list: ReturnType<typeof useConversations>;
  mode: MessagesMode;
  search: string;
  onSearch: (search: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  emptyAction?: React.ReactNode;
}) {
  const items = list.data?.items;
  let body: React.ReactNode;
  if (list.error && !items) {
    body = (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  } else if (!items) {
    body = (
      <div className="flex flex-col gap-2 p-3" aria-busy="true">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-14 w-full" />
        ))}
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState
        icon={MessagesSquare}
        title={search ? "No one matches" : "No conversations yet"}
        description={
          mode === "agent"
            ? "Start one from a client or owner page (they need a portal login)."
            : "Write to your agent here."
        }
        action={emptyAction}
      />
    );
  } else {
    body = (
      <ul className="flex flex-col">
        {items.map((conversation) => {
          const isSelected = conversation.id === selectedId;
          const last = conversation.lastMessage;
          return (
            <li key={conversation.id}>
              <button
                type="button"
                onClick={() => onSelect(conversation.id)}
                aria-current={isSelected ? "true" : undefined}
                className={cn(
                  "flex w-full flex-col gap-1 border-b px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                  isSelected && "bg-primary-soft",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "truncate text-sm",
                      conversation.unreadCount > 0 && "font-semibold",
                    )}
                  >
                    {conversation.with.name}
                  </span>
                  {last && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatRelativeDateTime(last.sentAt)}
                    </span>
                  )}
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-muted-foreground">
                    {last
                      ? `${last.sentByMe ? "You: " : ""}${last.preview ?? "Message deleted"}`
                      : ROLE_LABELS[conversation.with.role]}
                  </span>
                  {conversation.unreadCount > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
                      {conversation.unreadCount}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="flex min-h-0 flex-col">
      {mode === "agent" && (
        <div className="relative border-b p-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search by name"
            aria-label="Search conversations"
            className="pl-9"
          />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
    </div>
  );
}
