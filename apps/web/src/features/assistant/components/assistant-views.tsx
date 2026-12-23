"use client";

import { History, Loader2, Mic, SendHorizontal, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatRelativeDateTime } from "@/lib/format";
import { CAPABILITIES } from "../capabilities";
import type { AssistantChat } from "../hooks/use-assistant-chat";
import { useAssistantConversations } from "../hooks/use-assistant";
import {
  MAX_RECORDING_SECONDS,
  recordingClock,
  useVoiceRecorder,
} from "../hooks/use-voice-recorder";
import type { AssistantConversationDetail } from "../types";
import { MESSAGE_MAX_LENGTH } from "../types";
import { AssistantComposer } from "./assistant-composer";
import { AssistantThread } from "./assistant-thread";
import { VoiceButton } from "./voice-button";

function ThreadSkeleton() {
  return (
    <div
      className="flex flex-col gap-3"
      aria-busy="true"
      aria-label="Loading conversation"
    >
      <Skeleton className="ml-auto h-9 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-16 w-3/4" />
    </div>
  );
}

/** The latest exchange only: from the agent's last message to now. */
function latestPart(
  conversation: AssistantConversationDetail,
): AssistantConversationDetail {
  const lastAgent = conversation.messages.findLastIndex(
    (message) => message.kind === "agent",
  );
  return {
    ...conversation,
    messages: conversation.messages.slice(Math.max(lastAgent, 0)),
  };
}

function ConversationBody({
  chat,
  latestOnly,
  onNavigate,
}: {
  chat: AssistantChat;
  latestOnly: boolean;
  onNavigate: () => void;
}) {
  const { conversation } = chat;
  if (chat.conversationId === null) return null;
  if (chat.gone) {
    return (
      <EmptyState
        icon={History}
        title="Conversation not available"
        description="Conversations are deleted after 30 days."
      />
    );
  }
  if (conversation.error) {
    return (
      <SectionError
        error={conversation.error}
        onRetry={() => void conversation.refetch()}
      />
    );
  }
  if (!conversation.data) return <ThreadSkeleton />;
  return (
    <AssistantThread
      conversation={
        latestOnly ? latestPart(conversation.data) : conversation.data
      }
      onNavigate={onNavigate}
      showStart={!latestOnly}
    />
  );
}

interface ViewProps {
  chat: AssistantChat;
  onNavigate: () => void;
}

/**
 * Voice first (ai-assistant.md §5): it starts listening when opened; the
 * words land in a box the agent can fix, and only Send sends them.
 */
export function VoiceView({
  chat,
  onNavigate,
  autoStart,
}: ViewProps & { autoStart: boolean }) {
  const voice = useVoiceRecorder(chat.appendToDraft);
  const started = useRef(false);
  const { start } = voice;
  useEffect(() => {
    if (autoStart && !started.current && voice.supported) {
      started.current = true;
      void start();
    }
  }, [autoStart, start, voice.supported]);

  const busy = chat.sending || chat.answering;
  const recording = voice.state === "recording";
  const status = !voice.supported
    ? "Voice is not supported in this browser. Use Chat instead."
    : recording
      ? `Listening… ${recordingClock(voice.seconds)} of ${recordingClock(MAX_RECORDING_SECONDS)}. Tap to stop.`
      : voice.state === "transcribing"
        ? "Turning your words into text…"
        : chat.draft
          ? "Check the text, then send it."
          : "Tap the microphone and speak.";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-3 py-2">
        <Button
          type="button"
          variant={recording ? "destructive" : "default"}
          className="size-16 rounded-full"
          disabled={!voice.supported || voice.state === "transcribing" || busy}
          onClick={() => (recording ? voice.stop() : void voice.start())}
          aria-label={recording ? "Stop recording" : "Start speaking"}
        >
          {voice.state === "transcribing" ? (
            <Loader2 className="size-6 animate-spin" aria-hidden="true" />
          ) : recording ? (
            <Square className="size-6" aria-hidden="true" />
          ) : (
            <Mic className="size-6" aria-hidden="true" />
          )}
        </Button>
        <p
          className="text-center text-sm text-muted-foreground"
          aria-live="polite"
        >
          {status}
        </p>
      </div>

      {chat.draft && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            chat.send();
          }}
        >
          <label htmlFor="assistant-voice-text" className="sr-only">
            What you said
          </label>
          <Textarea
            id="assistant-voice-text"
            value={chat.draft}
            onChange={(event) => chat.setDraft(event.target.value)}
            maxLength={MESSAGE_MAX_LENGTH}
            rows={2}
            className="max-h-32 resize-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => chat.setDraft("")}
            >
              Clear
            </Button>
            <Button type="submit" disabled={busy || !chat.draft.trim()}>
              {chat.sending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <SendHorizontal aria-hidden="true" />
              )}
              Send
            </Button>
          </div>
        </form>
      )}

      <ConversationBody chat={chat} latestOnly onNavigate={onNavigate} />
    </div>
  );
}

/** The whole conversation and the typed input (with its own small mic). */
export function ChatView({ chat, onNavigate }: ViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {chat.conversationId === null ? (
          <p className="py-6 text-sm text-muted-foreground">
            Type what you need, or tap the microphone. For ideas, open
            &ldquo;What I can do&rdquo;.
          </p>
        ) : (
          <ConversationBody
            chat={chat}
            latestOnly={false}
            onNavigate={onNavigate}
          />
        )}
      </div>
      <div className="border-t pt-3">
        <AssistantComposer
          value={chat.draft}
          onChange={chat.setDraft}
          onSend={() => chat.send()}
          sending={chat.sending}
          answering={chat.answering}
          voice={
            <VoiceButton
              disabled={chat.sending || chat.answering}
              onText={chat.appendToDraft}
            />
          }
        />
      </div>
    </div>
  );
}

/** Everything the assistant can do, with examples to try. */
export function CapabilitiesView({ onTry }: { onTry: (text: string) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">
        It acts with your permissions only, and every change is in the audit
        log. Pick an example to put it in the chat, then edit and send it.
      </p>
      <ul className="flex flex-col gap-5">
        {CAPABILITIES.map((capability) => (
          <li key={capability.title} className="flex gap-3">
            <capability.icon
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3 className="text-sm font-medium">{capability.title}</h3>
              <p className="text-sm text-muted-foreground">
                {capability.description}
              </p>
              <div className="flex flex-col items-start gap-1">
                {capability.examples.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => onTry(example)}
                    className="rounded-md text-left text-sm text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    &ldquo;{example}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Not yet: sending messages, deleting records, offers, contracts,
        documents and photos. Use the CRM screens for those.
      </p>
    </div>
  );
}

/** Conversations from the last 30 days. */
export function HistoryView({ onOpen }: { onOpen: (id: string) => void }) {
  const list = useAssistantConversations(true);
  if (list.error) {
    return (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  }
  if (!list.data) {
    return (
      <div
        className="flex flex-col gap-2"
        aria-busy="true"
        aria-label="Loading conversations"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  if (list.data.items.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No conversations yet"
        description="Conversations are kept for 30 days."
      />
    );
  }
  return (
    <ul
      className="flex flex-col"
      aria-label="Conversations from the last 30 days"
    >
      {list.data.items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onOpen(item.id)}
            className="flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="line-clamp-1 text-sm font-medium">
              {item.title}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatRelativeDateTime(item.updatedAt)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
