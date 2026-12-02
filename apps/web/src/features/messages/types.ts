export type MessagesMode = "agent" | "portal";

export interface Conversation {
  id: string;
  type: "AGENT_CLIENT" | "AGENT_OWNER";
  with: {
    name: string;
    role: "CLIENT" | "OWNER" | "AGENT";
    /** Agents: the client or owner record. */
    recordId: string | null;
  };
  lastMessage: {
    /** Null when it was deleted. */
    preview: string | null;
    sentByMe: boolean;
    sentAt: string;
  } | null;
  unreadCount: number;
  /** The other side can no longer read it. */
  closed: boolean;
}

export interface ConversationPage {
  items: Conversation[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Message {
  id: string;
  /** Null once deleted. */
  body: string | null;
  deleted: boolean;
  sentByMe: boolean;
  senderName: string;
  sentAt: string;
  canDelete: boolean;
}

export interface MessagePage {
  conversation: Conversation;
  /** Newest first. */
  items: Message[];
  hasMore: boolean;
  /** When the other side last read ("Seen"). */
  otherReadAt: string | null;
}

export interface PortalAccount {
  id: string;
  email: string;
  name: string;
  active: boolean;
}

export interface PortalLogin {
  linked: PortalAccount | null;
  candidate: PortalAccount | null;
  canLink: boolean;
  canUnlink: boolean;
}

/** messages.md §1. */
export const MAX_MESSAGE_LENGTH = 2000;
