"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatRelativeDateTime } from "@/lib/format";
import type { AssistantConversationDetail, AssistantMessage } from "../types";
import { ActionLine } from "./action-line";
import { ConfirmCard } from "./confirm-card";

interface AssistantThreadProps {
  conversation: AssistantConversationDetail;
  /** The admin's view: no buttons, no links out. */
  readOnly?: boolean;
  onNavigate?: () => void;
  /** "Started …" above the messages (off for the latest exchange only). */
  showStart?: boolean;
}

function Message({
  message,
  readOnly,
  onNavigate,
}: {
  message: AssistantMessage;
  readOnly: boolean;
  onNavigate?: () => void;
}) {
  switch (message.kind) {
    case "agent":
      return (
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
            {message.text}
          </p>
        </div>
      );
    case "assistant":
      return (
        <p className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-wrap">
          {message.text}
        </p>
      );
    case "action":
      return message.action ? (
        <ActionLine
          action={message.action}
          text={message.text}
          linkable={!readOnly}
          onNavigate={onNavigate}
        />
      ) : null;
    case "confirm":
      return message.confirm ? (
        <ConfirmCard card={message.confirm} readOnly={readOnly} />
      ) : null;
  }
}

/** The conversation, oldest first, kept scrolled to the newest message. */
export function AssistantThread({
  conversation,
  readOnly = false,
  onNavigate,
  showStart = true,
}: AssistantThreadProps) {
  const end = useRef<HTMLDivElement>(null);
  const count = conversation.messages.length;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count, conversation.isAnswering]);

  return (
    <div className="flex flex-col gap-3">
      {showStart && (
        <p className="text-xs text-muted-foreground">
          Started {formatRelativeDateTime(conversation.createdAt)}
        </p>
      )}
      {/* New replies are read out by screen readers as they arrive. */}
      <div className="flex flex-col gap-3" aria-live="polite">
        {conversation.messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            readOnly={readOnly}
            onNavigate={onNavigate}
          />
        ))}
        {conversation.isAnswering && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Working on it…
          </p>
        )}
      </div>
      <div ref={end} />
    </div>
  );
}
