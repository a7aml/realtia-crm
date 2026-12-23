"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { assistantAdminApi, assistantApi } from "../api/assistant-api";
import type { AssistantConversationDetail } from "../types";

/** Refetched when the socket says "assistant:changed" (ADR 0011). */
export const ASSISTANT_KEY = "assistant";
/** While a turn runs, check often in case the live connection is down. */
const ANSWERING_POLL_MS = 1500;

export function useAssistantConversations(enabled: boolean) {
  return useQuery({
    queryKey: [ASSISTANT_KEY, "list"],
    queryFn: assistantApi.list,
    enabled,
  });
}

export function useAssistantConversation(id: string | null) {
  return useQuery({
    queryKey: [ASSISTANT_KEY, "detail", id],
    queryFn: () => assistantApi.get(id ?? ""),
    enabled: id !== null,
    refetchInterval: (query) =>
      query.state.data?.isAnswering ? ANSWERING_POLL_MS : false,
  });
}

function useAssistantWrite<Input, Output>(
  write: (input: Input) => Promise<Output>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [ASSISTANT_KEY] }),
  });
}

export const useStartConversation = () => useAssistantWrite(assistantApi.start);

export const useSendMessage = () => useAssistantWrite(assistantApi.send);

/** Confirm and Cancel answer with the conversation as it is now. */
function useCardAnswer(
  answer: (actionId: string) => Promise<AssistantConversationDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: answer,
    onSuccess: (detail) => {
      queryClient.setQueryData([ASSISTANT_KEY, "detail", detail.id], detail);
      void queryClient.invalidateQueries({ queryKey: [ASSISTANT_KEY, "list"] });
    },
  });
}

export const useConfirmAction = () => useCardAnswer(assistantApi.confirm);
export const useCancelAction = () => useCardAnswer(assistantApi.cancel);

export function useAgentAssistantConversations(agentId: string) {
  return useQuery({
    queryKey: [ASSISTANT_KEY, "admin", agentId, "list"],
    queryFn: () => assistantAdminApi.list(agentId),
  });
}

/** Opening one is audited (assistant_conversation.viewed), so fetch once. */
export function useAgentAssistantConversation(
  agentId: string,
  id: string | null,
) {
  return useQuery({
    queryKey: [ASSISTANT_KEY, "admin", agentId, "detail", id],
    queryFn: () => assistantAdminApi.get(agentId, id ?? ""),
    enabled: id !== null,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
