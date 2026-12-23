"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { describeAssistantError } from "../error-messages";
import {
  useAssistantConversation,
  useSendMessage,
  useStartConversation,
} from "./use-assistant";

/** One conversation and its draft, shared by the voice and chat views. */
export function useAssistantChat() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const conversation = useAssistantConversation(conversationId);
  const start = useStartConversation();
  const sendMessage = useSendMessage();

  const send = (text = draft) => {
    const content = text.trim();
    if (!content) return;
    const onSuccess = (result: { id: string }) => {
      setDraft("");
      setConversationId(result.id);
    };
    const onError = (error: unknown) =>
      toast.error(describeAssistantError(error).message);
    if (conversationId) {
      sendMessage.mutate({ conversationId, content }, { onSuccess, onError });
    } else {
      start.mutate(content, { onSuccess, onError });
    }
  };

  /** Adds spoken text to what is already typed. */
  const appendToDraft = (text: string) =>
    setDraft((current) =>
      current.trim() ? `${current.trim()} ${text}` : text,
    );

  return {
    conversationId,
    open: setConversationId,
    startNew: () => {
      setConversationId(null);
      setDraft("");
    },
    conversation,
    gone:
      conversation.error instanceof ApiError &&
      conversation.error.status === 404,
    draft,
    setDraft,
    appendToDraft,
    send,
    sending: start.isPending || sendMessage.isPending,
    answering: conversation.data?.isAnswering ?? false,
  };
}

export type AssistantChat = ReturnType<typeof useAssistantChat>;
