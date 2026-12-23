import { apiRequest } from "@/lib/api-client";
import type {
  AssistantConversation,
  AssistantConversationDetail,
  AssistantConversationPage,
} from "../types";

const BASE = "/assistant/conversations";
const PAGE_SIZE = "30";

export const assistantApi = {
  list: () =>
    apiRequest<AssistantConversationPage>(
      `${BASE}?page=1&pageSize=${PAGE_SIZE}`,
    ),

  get: (id: string) => apiRequest<AssistantConversationDetail>(`${BASE}/${id}`),

  /** Starts a conversation with its first message (answered in the background). */
  start: (content: string) =>
    apiRequest<AssistantConversation>(BASE, {
      method: "POST",
      body: { content },
    }),

  send: (input: { conversationId: string; content: string }) =>
    apiRequest<AssistantConversation>(
      `${BASE}/${input.conversationId}/messages`,
      { method: "POST", body: { content: input.content } },
    ),

  /** Speech to text for the input box; the clip is never stored. */
  transcribe: (clip: Blob) => {
    const form = new FormData();
    form.append("audio", clip, "clip");
    return apiRequest<{ text: string }>("/assistant/transcriptions", {
      method: "POST",
      body: form,
    });
  },

  confirm: (actionId: string) =>
    apiRequest<AssistantConversationDetail>(
      `/assistant/actions/${actionId}/confirm`,
      { method: "POST" },
    ),

  cancel: (actionId: string) =>
    apiRequest<AssistantConversationDetail>(
      `/assistant/actions/${actionId}/cancel`,
      { method: "POST" },
    ),
};

/** An agent's conversations, read only, for admins (ai-assistant.md §6). */
export const assistantAdminApi = {
  list: (agentId: string) =>
    apiRequest<AssistantConversationPage>(
      `/admin/agents/${agentId}/assistant-conversations?page=1&pageSize=${PAGE_SIZE}`,
    ),

  get: (agentId: string, id: string) =>
    apiRequest<AssistantConversationDetail>(
      `/admin/agents/${agentId}/assistant-conversations/${id}`,
    ),
};
