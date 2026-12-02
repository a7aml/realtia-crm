import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  afterCommit,
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import { scopedAgentId } from '../access/record-scope.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationSignals } from '../notifications/notification-signals.js';
import { ConversationsRepository } from './conversations.repository.js';
import type {
  ConversationDto,
  ConversationPageDto,
  ListConversationsQueryDto,
  ListMessagesQueryDto,
  MessageDto,
  MessagePageDto,
  OpenConversationDto,
} from './dto/messages.dto.js';
import { messageErrors } from './messages.errors.js';
import { messagesPolicy } from './messages.policy.js';
import type {
  ConversationListRow,
  ConversationRow,
  MessageRow,
  MessagesViewer,
} from './messages.types.js';

const PREVIEW_LENGTH = 120;

const preview = (body: string) =>
  body.length > PREVIEW_LENGTH ? `${body.slice(0, PREVIEW_LENGTH - 1)}…` : body;

/** Messages between agents and their clients and owners (messages.md). */
@Injectable()
export class MessagesService {
  constructor(
    private readonly conversations: ConversationsRepository,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly signals: NotificationSignals,
    private readonly prisma: PrismaService,
  ) {}

  async list(
    user: AuthUser,
    query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    const viewer = await this.viewerOf(user);
    const { rows, total } = await this.conversations.list(
      viewer,
      query.search || null,
      { page: query.page, pageSize: query.pageSize },
    );
    return {
      items: rows.map((row) => this.toConversation(viewer, row)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async unreadCount(user: AuthUser): Promise<{ count: number }> {
    const viewer = await this.viewerOf(user);
    return { count: await this.conversations.unreadTotal(viewer) };
  }

  /**
   * §1–2: opens the conversation, starting it the first time. Agents name
   * their own client or owner, who must have a portal login; portal users
   * get the one with their assigned agent.
   */
  async open(
    user: AuthUser,
    input: OpenConversationDto,
    context: RequestContext,
  ): Promise<ConversationDto> {
    const viewer = await this.viewerOf(user);
    const record = await this.recordFor(viewer, input);
    const { id, created } = await this.transactions.run(async (tx) => {
      const opened = await this.conversations.open(record, tx);
      if (opened.created) {
        await this.audit.record(
          context,
          {
            action: 'conversation.started',
            entityType: 'Conversation',
            entityId: opened.id,
            after: {
              clientId: 'clientId' in record ? record.clientId : null,
              ownerId: 'ownerId' in record ? record.ownerId : null,
            },
          },
          tx,
        );
      }
      return opened;
    });
    const conversation = await this.mustOpen(viewer, id);
    if (created) this.signal(conversation, null);
    return this.toConversation(viewer, {
      ...conversation,
      unreadCount: 0,
      lastBody: null,
      lastSenderId: null,
      lastSentAt: null,
      lastDeleted: false,
    });
  }

  /** A page of messages, newest first, and when the other side last read. */
  async messages(
    user: AuthUser,
    conversationId: string,
    query: ListMessagesQueryDto,
  ): Promise<MessagePageDto> {
    const viewer = await this.viewerOf(user);
    const conversation = await this.mustOpen(viewer, conversationId);
    let before: { createdAt: Date; id: string } | null = null;
    if (query.before) {
      const message = await this.conversations.findMessage(query.before);
      if (!message || message.conversationId !== conversationId) {
        throw messageErrors.cursorInvalid();
      }
      before = { createdAt: message.createdAt, id: message.id };
    }
    // One extra row tells whether older messages exist.
    const rows = await this.conversations.messages(
      conversationId,
      before,
      query.limit + 1,
    );
    const counterpart = messagesPolicy.counterpartOf(viewer, conversation);
    const otherReadAt = await this.conversations.lastReadAt(
      conversationId,
      counterpart.userId,
    );
    const now = new Date();
    return {
      conversation: this.toConversation(viewer, {
        ...conversation,
        unreadCount: await this.conversations.unreadIn(conversationId, user.id),
        lastBody: null,
        lastSenderId: null,
        lastSentAt: null,
        lastDeleted: false,
      }),
      items: rows
        .slice(0, query.limit)
        .map((row) => this.toMessage(viewer, row, now)),
      hasMore: rows.length > query.limit,
      otherReadAt: otherReadAt?.toISOString() ?? null,
    };
  }

  /** §1, §4: a text message; refused once the other side cannot read. */
  async send(
    user: AuthUser,
    conversationId: string,
    body: string,
  ): Promise<MessageDto> {
    const viewer = await this.viewerOf(user);
    const conversation = await this.mustOpen(viewer, conversationId);
    if (messagesPolicy.isClosed(viewer, conversation)) {
      throw messageErrors.closed();
    }
    const id = await this.transactions.run(async (tx) => {
      // Re-checked in the transaction: access may have just changed.
      await this.mustOpenIn(viewer, conversationId, tx);
      const messageId = await this.conversations.addMessage(
        conversationId,
        user.id,
        body,
        tx,
      );
      // Sending counts as having read everything before it.
      await this.conversations.markRead(
        conversationId,
        user.id,
        new Date(),
        tx,
      );
      this.signal(conversation, tx);
      return messageId;
    });
    const row = await this.conversations.messageRow(id);
    if (!row) throw messageErrors.messageNotFound();
    return this.toMessage(viewer, row, new Date());
  }

  /** §4: read up to now; the other side then sees "Seen". */
  async markRead(user: AuthUser, conversationId: string): Promise<void> {
    const viewer = await this.viewerOf(user);
    const conversation = await this.mustOpen(viewer, conversationId);
    await this.transactions.run(async (tx) => {
      await this.conversations.markRead(
        conversationId,
        user.id,
        new Date(),
        tx,
      );
      this.signal(conversation, tx);
    });
  }

  /** Decisions: the sender deletes within 15 minutes; "Message deleted" stays. */
  async deleteMessage(
    user: AuthUser,
    messageId: string,
    context: RequestContext,
  ): Promise<void> {
    const viewer = await this.viewerOf(user);
    const message = await this.conversations.findMessage(messageId);
    if (!message) throw messageErrors.messageNotFound();
    const conversation = await this.conversations.findById(
      message.conversationId,
    );
    if (!conversation || !messagesPolicy.canOpen(viewer, conversation)) {
      throw messageErrors.messageNotFound();
    }
    if (message.senderId !== user.id) throw new ForbiddenException();
    if (!messagesPolicy.canDelete(viewer, message, new Date())) {
      throw messageErrors.deleteWindowClosed();
    }
    await this.transactions.run(async (tx) => {
      if (
        !(await this.conversations.softDeleteMessage(messageId, new Date(), tx))
      ) {
        throw messageErrors.messageNotFound();
      }
      await this.audit.record(
        context,
        {
          action: 'message.deleted',
          entityType: 'Conversation',
          entityId: conversation.id,
          before: { messageId },
        },
        tx,
      );
      this.signal(conversation, tx);
    });
  }

  private async viewerOf(user: AuthUser): Promise<MessagesViewer> {
    if (user.role === UserRole.ADMIN) {
      // Decisions: conversations are private between agent and contact.
      throw new ForbiddenException();
    }
    const agentProfileId =
      user.role === UserRole.AGENT
        ? scopedAgentId(await this.access.scopeFor(user))
        : null;
    return { userId: user.id, role: user.role, agentProfileId };
  }

  /** The client or owner a conversation is opened for (§2). */
  private async recordFor(
    viewer: MessagesViewer,
    input: OpenConversationDto,
  ): Promise<{ clientId: string } | { ownerId: string }> {
    if (viewer.role === UserRole.AGENT) {
      if (Boolean(input.clientId) === Boolean(input.ownerId)) {
        throw new BadRequestException('Send clientId or ownerId.');
      }
      const record = input.clientId
        ? await this.prisma.client.findFirst({
            where: { id: input.clientId, deletedAt: null },
            select: { id: true, assignedAgentId: true, user: true },
          })
        : await this.prisma.owner.findFirst({
            where: { id: input.ownerId, deletedAt: null },
            select: { id: true, assignedAgentId: true, user: true },
          });
      if (!record || record.assignedAgentId !== viewer.agentProfileId) {
        throw messageErrors.recordNotFound();
      }
      if (
        !record.user ||
        record.user.status !== 'ACTIVE' ||
        record.user.deletedAt !== null
      ) {
        throw messageErrors.noPortalLogin();
      }
      return input.clientId ? { clientId: record.id } : { ownerId: record.id };
    }
    // A portal user: their own record, which must have an agent.
    const where = { userId: viewer.userId, deletedAt: null };
    const mine =
      viewer.role === UserRole.CLIENT
        ? await this.prisma.client.findFirst({
            where,
            select: { id: true, assignedAgentId: true },
          })
        : await this.prisma.owner.findFirst({
            where,
            select: { id: true, assignedAgentId: true },
          });
    if (!mine) throw messageErrors.recordNotFound();
    if (!mine.assignedAgentId) throw messageErrors.noAgent();
    return viewer.role === UserRole.CLIENT
      ? { clientId: mine.id }
      : { ownerId: mine.id };
  }

  private async mustOpen(
    viewer: MessagesViewer,
    id: string,
  ): Promise<ConversationRow> {
    const conversation = await this.conversations.findById(id);
    if (!conversation || !messagesPolicy.canOpen(viewer, conversation)) {
      throw messageErrors.conversationNotFound();
    }
    return conversation;
  }

  private async mustOpenIn(
    viewer: MessagesViewer,
    id: string,
    tx: DbClient,
  ): Promise<void> {
    const conversation = await this.conversations.findById(id, tx);
    if (!conversation || !messagesPolicy.canOpen(viewer, conversation)) {
      throw messageErrors.conversationNotFound();
    }
    if (messagesPolicy.isClosed(viewer, conversation)) {
      throw messageErrors.closed();
    }
  }

  /** Both sides' tabs refetch, after commit (or at once without a tx). */
  private signal(conversation: ConversationRow, tx: DbClient | null): void {
    const send = async () => {
      await Promise.all(
        messagesPolicy
          .audience(conversation)
          .map((userId) => this.signals.changed(userId, 'messages')),
      );
    };
    if (tx) afterCommit(tx, send);
    else void send();
  }

  private toConversation(
    viewer: MessagesViewer,
    row: ConversationListRow,
  ): ConversationDto {
    const isAgent = viewer.role === UserRole.AGENT;
    return {
      id: row.id,
      type: row.type,
      with: isAgent
        ? {
            name: row.recordName,
            role: row.clientId ? 'CLIENT' : 'OWNER',
            recordId: row.clientId ?? row.ownerId,
          }
        : {
            name: row.agentName ?? 'Your agent',
            role: 'AGENT',
            recordId: null,
          },
      lastMessage: row.lastSentAt
        ? {
            preview:
              row.lastDeleted || row.lastBody === null
                ? null
                : preview(row.lastBody),
            sentByMe: row.lastSenderId === viewer.userId,
            sentAt: row.lastSentAt.toISOString(),
          }
        : null,
      unreadCount: row.unreadCount,
      closed: messagesPolicy.isClosed(viewer, row),
    };
  }

  private toMessage(
    viewer: MessagesViewer,
    row: MessageRow,
    now: Date,
  ): MessageDto {
    const deleted = row.deletedAt !== null;
    return {
      id: row.id,
      body: deleted ? null : row.body,
      deleted,
      sentByMe: row.senderId === viewer.userId,
      senderName: row.senderName,
      sentAt: row.createdAt.toISOString(),
      canDelete: messagesPolicy.canDelete(viewer, row, now),
    };
  }
}
