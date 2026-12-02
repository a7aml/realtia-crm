import type {
  ConversationType,
  UserRole,
} from '../../generated/prisma/client.js';

export const MAX_MESSAGE_LENGTH = 2000;

/** The sender may delete a message this long after sending it (decisions). */
export const DELETE_WINDOW_MINUTES = 15;

/** A message unread this long earns one bell notification (§4). */
export const UNREAD_REMINDER_AFTER_MINUTES = 60;

/** Older unread messages are not reminded of again. */
export const UNREAD_REMINDER_LOOKBACK_HOURS = 24;

/** Who is asking, as the rules need them. */
export interface MessagesViewer {
  userId: string;
  role: UserRole;
  /** Agents only: their profile (records are assigned to it). */
  agentProfileId: string | null;
}

/** A conversation with the people and record that decide access. */
export interface ConversationRow {
  id: string;
  type: ConversationType;
  clientId: string | null;
  ownerId: string | null;
  createdAt: Date;
  lastMessageAt: Date | null;
  recordName: string;
  recordDeleted: boolean;
  agentProfileId: string | null;
  agentUserId: string | null;
  agentName: string | null;
  agentActive: boolean;
  portalUserId: string | null;
  portalActive: boolean;
}

/** A conversation in the viewer's list. */
export interface ConversationListRow extends ConversationRow {
  unreadCount: number;
  lastBody: string | null;
  lastSenderId: string | null;
  lastSentAt: Date | null;
  lastDeleted: boolean;
}

export interface MessageRow {
  id: string;
  body: string;
  senderId: string;
  senderName: string;
  createdAt: Date;
  deletedAt: Date | null;
}
