"use client";

import { AnimatePresence, m } from "motion/react";
import { fadeUp } from "@/lib/motion";
import { ArrowLeft, Loader2, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import {
  Fragment,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatTime } from "@/lib/format";
import { formatDue } from "@/features/tasks/due";
import { describeMessagesError } from "../error-messages";
import {
  useDeleteMessage,
  useMarkRead,
  useSendMessage,
  useThread,
} from "../hooks/use-messages";
import { MAX_MESSAGE_LENGTH, type Message, type MessagesMode } from "../types";

const dayLabel = (iso: string) => formatDue(iso).split(",")[0] ?? "";

/** Type, Enter sends, Shift+Enter starts a new line (§3). */
function Composer({
  conversationId,
  closed,
}: {
  conversationId: string;
  closed: boolean;
}) {
  const [text, setText] = useState("");
  const send = useSendMessage();
  const submit = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(
      { conversationId, body },
      {
        onSuccess: () => setText(""),
        onError: (error) => toast.error(describeMessagesError(error).message),
      },
    );
  };
  if (closed) {
    return (
      <p className="border-t p-4 text-sm text-muted-foreground">
        This conversation is closed: the other person can no longer read it.
      </p>
    );
  }
  return (
    <form
      className="flex items-end gap-2 border-t p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Textarea
        value={text}
        rows={2}
        maxLength={MAX_MESSAGE_LENGTH}
        placeholder="Write a message"
        aria-label="Message"
        className="max-h-40 min-h-11 resize-none"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <Button
        type="submit"
        size="icon"
        aria-label="Send"
        disabled={!text.trim() || send.isPending}
      >
        {send.isPending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Send aria-hidden="true" />
        )}
      </Button>
    </form>
  );
}

function Bubble({ message, seen }: { message: Message; seen: boolean }) {
  const remove = useDeleteMessage();
  return (
    <m.li
      variants={fadeUp}
      initial="hidden"
      animate="shown"
      className={cn(
        "group flex flex-col gap-1",
        message.sentByMe ? "items-end" : "items-start",
      )}
    >
      <div className="flex max-w-[85%] items-center gap-1 sm:max-w-[70%]">
        {message.canDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="opacity-0 transition-opacity duration-(--motion-fast) group-hover:opacity-100 focus-visible:opacity-100"
            aria-label="Delete this message"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(message.id, {
                onError: (error) =>
                  toast.error(describeMessagesError(error).message),
              })
            }
          >
            <Trash2 aria-hidden="true" />
          </Button>
        )}
        <div
          className={cn(
            "rounded-lg px-3 py-2 text-sm break-words whitespace-pre-line",
            message.deleted
              ? "border text-muted-foreground italic"
              : message.sentByMe
                ? "bg-primary text-primary-foreground"
                : "bg-muted",
          )}
        >
          {message.deleted ? "Message deleted" : message.body}
        </div>
      </div>
      <span className="text-xs text-muted-foreground">
        {formatTime(message.sentAt)}
        {seen && " · Seen"}
      </span>
    </m.li>
  );
}

/** The right pane: one conversation, oldest at the top (§3–4). */
export function MessageThread({
  conversationId,
  mode,
  onBack,
}: {
  conversationId: string;
  mode: MessagesMode;
  onBack: () => void;
}) {
  const thread = useThread(conversationId);
  const markRead = useMarkRead();
  const bottom = useRef<HTMLDivElement>(null);
  const first = thread.data?.pages[0];
  const conversation = first?.conversation;
  const newestId = first?.items[0]?.id;
  // Oldest first on screen; pages arrive newest first.
  const messages = (thread.data?.pages ?? [])
    .flatMap((page) => page.items)
    .reverse();
  const lastMine = [...messages].reverse().find((item) => item.sentByMe);
  const seenId =
    lastMine && first?.otherReadAt && first.otherReadAt >= lastMine.sentAt
      ? lastMine.id
      : null;

  // §4: opening it marks it read; new messages while open do too.
  const unread = conversation?.unreadCount ?? 0;
  const { mutate: read } = markRead;
  useEffect(() => {
    if (unread > 0) read(conversationId);
  }, [conversationId, unread, newestId, read]);

  // Keep the newest message in view.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [newestId]);

  if (thread.error && !thread.data) {
    return (
      <div className="p-4">
        <SectionError
          error={thread.error}
          onRetry={() => void thread.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Back to conversations"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        {conversation ? (
          <div className="flex min-w-0 flex-col">
            <h2 className="truncate text-base font-semibold">
              {mode === "agent" && conversation.with.recordId ? (
                <Link
                  href={`/${conversation.with.role === "CLIENT" ? "clients" : "owners"}/${conversation.with.recordId}`}
                  className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {conversation.with.name}
                </Link>
              ) : (
                conversation.with.name
              )}
            </h2>
            <span className="text-xs text-muted-foreground">
              {conversation.with.role === "AGENT"
                ? "Your agent"
                : conversation.with.role === "CLIENT"
                  ? "Client"
                  : "Owner"}
            </span>
          </div>
        ) : (
          <Skeleton className="h-6 w-40" />
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto p-4"
        aria-live="polite"
        aria-busy={thread.isFetching}
      >
        {thread.hasNextPage && (
          <div className="mb-4 flex justify-center">
            <Button
              variant="outline"
              disabled={thread.isFetchingNextPage}
              onClick={() => void thread.fetchNextPage()}
            >
              {thread.isFetchingNextPage ? "Loading…" : "Show older messages"}
            </Button>
          </div>
        )}
        {!thread.data ? (
          <div className="flex flex-col gap-3" aria-label="Loading messages">
            {[0, 1, 2].map((row) => (
              <Skeleton
                key={row}
                className={cn("h-10 w-2/3", row % 2 && "self-end")}
              />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No messages yet. Say hello.
          </p>
        ) : (
          <ol className="flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {messages.map((message, index) => {
                const day = dayLabel(message.sentAt);
                const showDay =
                  index === 0 || dayLabel(messages[index - 1]!.sentAt) !== day;
                return (
                  <Fragment key={message.id}>
                    {showDay && (
                      <li className="py-2 text-center text-xs text-muted-foreground">
                        {day}
                      </li>
                    )}
                    <Bubble message={message} seen={message.id === seenId} />
                  </Fragment>
                );
              })}
            </AnimatePresence>
          </ol>
        )}
        <div ref={bottom} />
      </div>
      {conversation && (
        <Composer
          conversationId={conversationId}
          closed={conversation.closed}
        />
      )}
    </div>
  );
}
