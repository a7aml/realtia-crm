"use client";

import { MessagesSquare } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { describeMessagesError } from "../error-messages";
import { useConversations, useOpenConversation } from "../hooks/use-messages";
import type { MessagesMode } from "../types";
import { ConversationList } from "./conversation-list";
import { MessageThread } from "./message-thread";

const SEARCH_DELAY_MS = 300;

/**
 * Messages (messages.md §3): the list and the open conversation side by
 * side, one at a time on small screens. `?c=<id>` is the open one.
 */
export function MessagesView({ mode }: { mode: MessagesMode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedId = params.get("c");
  const [search, setSearch] = useState("");
  const list = useConversations(useDebounced(search, SEARCH_DELAY_MS));
  const open = useOpenConversation();

  const select = (id: string | null) =>
    router.replace(id ? `${pathname}?c=${id}` : pathname, { scroll: false });

  // A portal user has one conversation: with their agent.
  const startWithAgent =
    mode === "portal" ? (
      <Button
        disabled={open.isPending}
        onClick={() =>
          open.mutate(
            {},
            {
              onSuccess: (conversation) => select(conversation.id),
              onError: (error) =>
                toast.error(describeMessagesError(error).message),
            },
          )
        }
      >
        Message your agent
      </Button>
    ) : undefined;

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Messages</h1>
        <p className="text-sm text-muted-foreground">
          {mode === "agent"
            ? "Conversations with your clients and owners."
            : "Your conversation with your agent."}
        </p>
      </div>
      <div className="flex h-[calc(100dvh-14rem)] min-h-[28rem] overflow-hidden rounded-lg border bg-card">
        <div
          className={cn(
            "flex w-full flex-col border-r md:w-80 md:shrink-0",
            selectedId && "hidden md:flex",
          )}
        >
          <ConversationList
            list={list}
            mode={mode}
            search={search}
            onSearch={setSearch}
            selectedId={selectedId}
            onSelect={select}
            emptyAction={startWithAgent}
          />
        </div>
        <div
          className={cn(
            "min-w-0 flex-1 flex-col",
            selectedId ? "flex" : "hidden md:flex",
          )}
        >
          {selectedId ? (
            <MessageThread
              key={selectedId}
              conversationId={selectedId}
              mode={mode}
              onBack={() => select(null)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
              <MessagesSquare className="size-6" aria-hidden="true" />
              Choose a conversation.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
