import { UserRole } from '../../generated/prisma/client.js';
import {
  type ConversationRow,
  DELETE_WINDOW_MINUTES,
  type MessageRow,
  type MessagesViewer,
} from './messages.types.js';

const MINUTE_MS = 60_000;

/** Who may do what with messages (docs/business/messages.md §2). */
export const messagesPolicy = {
  /**
   * Access follows the record: its current agent, or the portal login now
   * linked to it. Admins never read conversations (decisions).
   */
  canOpen(viewer: MessagesViewer, conversation: ConversationRow): boolean {
    if (conversation.recordDeleted) return false;
    switch (viewer.role) {
      case UserRole.AGENT:
        return (
          viewer.agentProfileId !== null &&
          conversation.agentProfileId === viewer.agentProfileId
        );
      case UserRole.CLIENT:
        return (
          conversation.clientId !== null &&
          conversation.portalUserId === viewer.userId
        );
      case UserRole.OWNER:
        return (
          conversation.ownerId !== null &&
          conversation.portalUserId === viewer.userId
        );
      default:
        return false;
    }
  },

  /** The other person in the conversation, as the viewer sees it. */
  counterpartOf(
    viewer: MessagesViewer,
    conversation: ConversationRow,
  ): { userId: string | null; active: boolean } {
    return viewer.role === UserRole.AGENT
      ? {
          userId: conversation.portalUserId,
          active: conversation.portalActive,
        }
      : { userId: conversation.agentUserId, active: conversation.agentActive };
  },

  /**
   * §2: closed when the other side cannot read (no linked login, no agent,
   * or a suspended or deleted account). History stays readable.
   */
  isClosed(viewer: MessagesViewer, conversation: ConversationRow): boolean {
    return !messagesPolicy.counterpartOf(viewer, conversation).active;
  },

  /** Its sender, within 15 minutes, while not deleted already. */
  canDelete(
    viewer: MessagesViewer,
    message: Pick<MessageRow, 'senderId' | 'createdAt' | 'deletedAt'>,
    now: Date,
  ): boolean {
    return (
      message.senderId === viewer.userId &&
      message.deletedAt === null &&
      now.getTime() - message.createdAt.getTime() <
        DELETE_WINDOW_MINUTES * MINUTE_MS
    );
  },

  /** Everyone who should hear that the conversation changed. */
  audience(conversation: ConversationRow): string[] {
    return [conversation.agentUserId, conversation.portalUserId].filter(
      (id): id is string => id !== null,
    );
  },
};
