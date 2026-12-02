import { apiRequest } from "@/lib/api-client";
import type {
  Conversation,
  ConversationPage,
  Message,
  MessagePage,
  PortalLogin,
} from "../types";

export type PortalRecordKind = "clients" | "owners";

export const messagesApi = {
  conversations: (search: string) => {
    const params = new URLSearchParams({ page: "1", pageSize: "50" });
    if (search.trim()) params.set("search", search.trim());
    return apiRequest<ConversationPage>(`/conversations?${params.toString()}`);
  },

  unreadCount: () =>
    apiRequest<{ count: number }>("/conversations/unread-count"),

  /** Agents name the client or owner; portal users send nothing. */
  open: (input: { clientId?: string; ownerId?: string }) =>
    apiRequest<Conversation>("/conversations", { method: "POST", body: input }),

  messages: (conversationId: string, before: string | null) => {
    const params = new URLSearchParams({ limit: "30" });
    if (before) params.set("before", before);
    return apiRequest<MessagePage>(
      `/conversations/${conversationId}/messages?${params.toString()}`,
    );
  },

  send: (conversationId: string, body: string) =>
    apiRequest<Message>(`/conversations/${conversationId}/messages`, {
      method: "POST",
      body: { body },
    }),

  markRead: (conversationId: string) =>
    apiRequest<void>(`/conversations/${conversationId}/read`, {
      method: "POST",
    }),

  deleteMessage: (messageId: string) =>
    apiRequest<void>(`/messages/${messageId}`, { method: "DELETE" }),

  portalLogin: (kind: PortalRecordKind, id: string) =>
    apiRequest<PortalLogin>(`/${kind}/${id}/portal-login`),

  linkPortalLogin: (kind: PortalRecordKind, id: string) =>
    apiRequest<PortalLogin>(`/${kind}/${id}/portal-login`, { method: "POST" }),

  unlinkPortalLogin: (kind: PortalRecordKind, id: string) =>
    apiRequest<PortalLogin>(`/${kind}/${id}/portal-login`, {
      method: "DELETE",
    }),
};
