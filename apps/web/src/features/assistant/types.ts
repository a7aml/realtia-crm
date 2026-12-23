/** The assistant's API shapes (apps/api assistant module, ADR 0011). */

export const MESSAGE_MAX_LENGTH = 1000;

export interface AssistantConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** A turn is running; sending waits for it. */
  isAnswering: boolean;
}

export interface AssistantConversationPage {
  items: AssistantConversation[];
  total: number;
  page: number;
  pageSize: number;
}

export type ActionRecordType =
  "client" | "owner" | "property" | "deal" | "viewing" | "task";

export interface AssistantAction {
  tool: string;
  ok: boolean;
  error: string | null;
  record: { type: ActionRecordType; id: string } | null;
}

export interface ConfirmCard {
  actionId: string;
  tool: string;
  summary: Record<string, unknown>;
  /** False once confirmed, cancelled or expired (5 minutes). */
  isPending: boolean;
}

export interface AssistantMessage {
  id: string;
  createdAt: string;
  kind: "agent" | "assistant" | "action" | "confirm";
  text: string | null;
  action: AssistantAction | null;
  confirm: ConfirmCard | null;
}

export interface AssistantConversationDetail extends AssistantConversation {
  messages: AssistantMessage[];
}
