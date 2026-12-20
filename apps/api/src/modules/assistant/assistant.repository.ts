import { Injectable } from '@nestjs/common';
import { AssistantRole, type Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ConversationRow {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageRow {
  id: string;
  role: AssistantRole;
  content: string | null;
  toolCallId: string | null;
  toolName: string | null;
  toolArguments: Prisma.JsonValue;
  toolResult: Prisma.JsonValue;
  createdAt: Date;
}

export interface NewMessage {
  conversationId: string;
  role: AssistantRole;
  content?: string | null;
  toolCallId?: string | null;
  toolName?: string | null;
  toolArguments?: Prisma.InputJsonValue;
  toolResult?: Prisma.InputJsonValue;
  referencedIds?: string[];
}

const CONVERSATION = {
  id: true,
  title: true,
  createdAt: true,
  updatedAt: true,
} as const;

const MESSAGE = {
  id: true,
  role: true,
  content: true,
  toolCallId: true,
  toolName: true,
  toolArguments: true,
  toolResult: true,
  createdAt: true,
} as const;

/** Assistant conversations; every read is scoped to the agent's own. */
@Injectable()
export class AssistantRepository {
  constructor(private readonly prisma: PrismaService) {}

  createConversation(
    userId: string,
    title: string,
    content: string,
  ): Promise<ConversationRow> {
    return this.prisma.assistantConversation.create({
      data: {
        userId,
        title,
        messages: { create: { role: AssistantRole.USER, content } },
      },
      select: CONVERSATION,
    });
  }

  findOwn(id: string, userId: string): Promise<ConversationRow | null> {
    return this.prisma.assistantConversation.findFirst({
      where: { id, userId },
      select: CONVERSATION,
    });
  }

  async listOwn(
    userId: string,
    since: Date,
    page: { skip: number; take: number },
  ): Promise<{ rows: ConversationRow[]; total: number }> {
    const where = { userId, updatedAt: { gte: since } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.assistantConversation.findMany({
        where,
        select: CONVERSATION,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        ...page,
      }),
      this.prisma.assistantConversation.count({ where }),
    ]);
    return { rows, total };
  }

  /** Oldest first; at most `limit`, the newest ones. */
  async messages(conversationId: string, limit: number): Promise<MessageRow[]> {
    const rows = await this.prisma.assistantMessage.findMany({
      where: { conversationId },
      select: MESSAGE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.reverse();
  }

  /** Every record id a tool returned in this conversation (ADR 0011). */
  async seenIds(conversationId: string): Promise<Set<string>> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT unnest("referencedIds")::text AS id
      FROM assistant_messages
      WHERE "conversationId" = ${conversationId}::uuid
        AND role = 'TOOL'::"AssistantRole"`;
    return new Set(rows.map((row) => row.id));
  }

  addUserMessage(conversationId: string, content: string): Promise<void> {
    return this.addMessage({
      conversationId,
      role: AssistantRole.USER,
      content,
    });
  }

  /** Up to `batch` steps older than `before`; returns how many went. */
  deleteMessagesBefore(before: Date, batch: number): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM assistant_messages WHERE id IN (
        SELECT id FROM assistant_messages
        WHERE "createdAt" < ${before}
        LIMIT ${batch})`;
  }

  /** Conversations with no step left, idle since before `before`. */
  deleteEmptyConversationsBefore(before: Date): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM assistant_conversations c
      WHERE c."updatedAt" < ${before}
        AND NOT EXISTS (
          SELECT 1 FROM assistant_messages m WHERE m."conversationId" = c.id)`;
  }

  /** Adds a step and moves the conversation to the top of the list. */
  async addMessage(message: NewMessage): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.assistantMessage.create({ data: message }),
      this.prisma.assistantConversation.update({
        where: { id: message.conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
  }
}
