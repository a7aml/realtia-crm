"use client";

import { ArrowLeft, History } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeDateTime } from "@/lib/format";
import {
  useAgentAssistantConversation,
  useAgentAssistantConversations,
} from "../hooks/use-assistant";
import { AssistantThread } from "./assistant-thread";

function ListSkeleton() {
  return (
    <div
      className="flex flex-col gap-2"
      aria-busy="true"
      aria-label="Loading conversations"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-14 w-full" />
      ))}
    </div>
  );
}

function Thread({
  agentId,
  id,
  onBack,
}: {
  agentId: string;
  id: string;
  onBack: () => void;
}) {
  const conversation = useAgentAssistantConversation(agentId, id);
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Button variant="ghost" className="self-start" onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
        All conversations
      </Button>
      {conversation.error ? (
        <SectionError
          error={conversation.error}
          onRetry={() => void conversation.refetch()}
        />
      ) : conversation.data ? (
        <>
          <h3 className="text-base font-medium">{conversation.data.title}</h3>
          <AssistantThread conversation={conversation.data} readOnly />
        </>
      ) : (
        <ListSkeleton />
      )}
    </div>
  );
}

/**
 * ai-assistant.md §6: the agent's assistant conversations from the last 30
 * days, read only. Opening one is recorded in the audit log.
 */
export function AgentAssistantConversations({ agentId }: { agentId: string }) {
  const list = useAgentAssistantConversations(agentId);
  const [openId, setOpenId] = useState<string | null>(null);

  if (openId) {
    return (
      <Thread agentId={agentId} id={openId} onBack={() => setOpenId(null)} />
    );
  }
  return (
    <section
      aria-labelledby="assistant-conversations-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="assistant-conversations-heading"
          className="text-lg font-semibold"
        >
          Assistant conversations
        </h2>
        <p className="text-sm text-muted-foreground">
          Read only. Kept for 30 days. Opening a conversation is recorded in the
          audit log.
        </p>
      </div>
      {list.error ? (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <ListSkeleton />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No assistant conversations"
          description="This agent has not used the assistant in the last 30 days."
        />
      ) : (
        <ul className="flex max-w-2xl flex-col divide-y rounded-lg border">
          {list.data.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setOpenId(item.id)}
                className="flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="line-clamp-1 text-sm font-medium">
                  {item.title}
                </span>
                <span className="text-xs text-muted-foreground">
                  Last message {formatRelativeDateTime(item.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
