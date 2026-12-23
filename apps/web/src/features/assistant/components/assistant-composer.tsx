"use client";

import { Loader2, SendHorizontal } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useId,
} from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MESSAGE_MAX_LENGTH } from "../types";

interface AssistantComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  /** A turn is running: the next message waits for it. */
  answering: boolean;
  /** The mic button (voice input). */
  voice?: ReactNode;
}

export function AssistantComposer({
  value,
  onChange,
  onSend,
  sending,
  answering,
  voice,
}: AssistantComposerProps) {
  const inputId = useId();
  const helpId = useId();
  const text = value.trim();
  const canSend = text.length > 0 && !sending && !answering;

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (canSend) onSend();
  };
  // Enter sends; Shift+Enter starts a new line.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={inputId} className="sr-only">
        Message the assistant
      </label>
      <Textarea
        id={inputId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        maxLength={MESSAGE_MAX_LENGTH}
        rows={2}
        className="max-h-40 resize-none"
        placeholder="Book a viewing, add a note, read my day…"
        aria-describedby={helpId}
      />
      <div className="flex items-center justify-between gap-2">
        <p id={helpId} className="text-xs text-muted-foreground">
          {answering
            ? "Wait for the answer before sending again."
            : `${value.length} / ${MESSAGE_MAX_LENGTH}`}
        </p>
        <div className="flex items-center gap-2">
          {voice}
          <Button type="submit" disabled={!canSend}>
            {sending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <SendHorizontal aria-hidden="true" />
            )}
            Send
          </Button>
        </div>
      </div>
    </form>
  );
}
