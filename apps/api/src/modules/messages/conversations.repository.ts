import { Injectable } from '@nestjs/common';
import {
  ConversationType,
  Prisma,
  UserRole,
} from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type {
  ConversationListRow,
  ConversationRow,
  MessageRow,
  MessagesViewer,
} from './messages.types.js';

const ACTIVE = (alias: string) =>
  Prisma.raw(
    `(${alias}.id IS NOT NULL AND ${alias}.status = 'ACTIVE' AND ${alias}."deletedAt" IS NULL)`,
  );

const COLUMNS = Prisma.sql`
  c.id, c.type, c."clientId", c."ownerId", c."createdAt", c."lastMessageAt",
  COALESCE(cl."firstName" || ' ' || cl."lastName",
           o."firstName" || ' ' || o."lastName") AS "recordName",
  COALESCE(cl."deletedAt", o."deletedAt") IS NOT NULL AS "recordDeleted",
  COALESCE(cl."assignedAgentId", o."assignedAgentId") AS "agentProfileId",
  ap."userId" AS "agentUserId",
  au."firstName" || ' ' || au."lastName" AS "agentName",
  ${ACTIVE('au')} AS "agentActive",
  COALESCE(cl."userId", o."userId") AS "portalUserId",
  ${ACTIVE('pu')} AS "portalActive"`;

const FROM = Prisma.sql`
  FROM conversations c
  LEFT JOIN clients cl ON cl.id = c."clientId"
  LEFT JOIN owners o ON o.id = c."ownerId"
  LEFT JOIN agent_profiles ap ON ap.id = COALESCE(cl."assignedAgentId", o."assignedAgentId")
  LEFT JOIN users au ON au.id = ap."userId"
  LEFT JOIN users pu ON pu.id = COALESCE(cl."userId", o."userId")`;

/** The conversations the viewer may open (messages.md §2), as SQL. */
function visibleTo(viewer: MessagesViewer): Prisma.Sql {
  const live = Prisma.sql`COALESCE(cl."deletedAt", o."deletedAt") IS NULL`;
  switch (viewer.role) {
    case UserRole.AGENT:
      return viewer.agentProfileId
        ? Prisma.sql`${live} AND COALESCE(cl."assignedAgentId", o."assignedAgentId") = ${viewer.agentProfileId}::uuid`
        : Prisma.sql`FALSE`;
    case UserRole.CLIENT:
      return Prisma.sql`${live} AND cl."userId" = ${viewer.userId}::uuid`;
    case UserRole.OWNER:
      return Prisma.sql`${live} AND o."userId" = ${viewer.userId}::uuid`;
    default:
      return Prisma.sql`FALSE`;
  }
}

/** Messages from the other side the viewer has not read yet. */
const UNREAD = (userId: string) => Prisma.sql`
  (SELECT count(*)::int FROM messages m
   WHERE m."conversationId" = c.id AND m."senderId" <> ${userId}::uuid
     AND m."deletedAt" IS NULL
     AND m."createdAt" > COALESCE(
       (SELECT p."lastReadAt" FROM conversation_participants p
        WHERE p."conversationId" = c.id AND p."userId" = ${userId}::uuid),
       '-infinity'::timestamptz))`;

@Injectable()
export class ConversationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    id: string,
    db: DbClient = this.prisma,
  ): Promise<ConversationRow | null> {
    const rows = await db.$queryRaw<ConversationRow[]>`
      SELECT ${COLUMNS} ${FROM} WHERE c.id = ${id}::uuid`;
    return rows[0] ?? null;
  }

  async findByRecord(
    record: { clientId: string } | { ownerId: string },
    db: DbClient = this.prisma,
  ): Promise<ConversationRow | null> {
    const where =
      'clientId' in record
        ? Prisma.sql`c."clientId" = ${record.clientId}::uuid`
        : Prisma.sql`c."ownerId" = ${record.ownerId}::uuid`;
    const rows = await db.$queryRaw<ConversationRow[]>`
      SELECT ${COLUMNS} ${FROM} WHERE ${where}`;
    return rows[0] ?? null;
  }

  /** The viewer's conversations, latest first, with unread counts. */
  async list(
    viewer: MessagesViewer,
    search: string | null,
    page: { page: number; pageSize: number },
  ): Promise<{ rows: ConversationListRow[]; total: number }> {
    const conditions = [visibleTo(viewer)];
    if (search) {
      // Agents look for the client or owner; portal users for their agent.
      const name =
        viewer.role === UserRole.AGENT
          ? Prisma.sql`lower(COALESCE(cl."firstName" || ' ' || cl."lastName", o."firstName" || ' ' || o."lastName"))`
          : Prisma.sql`lower(au."firstName" || ' ' || au."lastName")`;
      conditions.push(
        Prisma.sql`${name} LIKE ${containsPattern(search)} ESCAPE '\\'`,
      );
    }
    const where = Prisma.join(conditions, ' AND ');
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ConversationListRow[]>`
        SELECT ${COLUMNS}, ${UNREAD(viewer.userId)} AS "unreadCount",
               last.body AS "lastBody", last."senderId" AS "lastSenderId",
               last."createdAt" AS "lastSentAt",
               (last."deletedAt" IS NOT NULL) AS "lastDeleted"
        ${FROM}
        LEFT JOIN LATERAL (
          SELECT m.body, m."senderId", m."createdAt", m."deletedAt"
          FROM messages m WHERE m."conversationId" = c.id
          ORDER BY m."createdAt" DESC, m.id DESC LIMIT 1
        ) last ON TRUE
        WHERE ${where}
        ORDER BY COALESCE(c."lastMessageAt", c."createdAt") DESC, c.id DESC
        LIMIT ${page.pageSize} OFFSET ${(page.page - 1) * page.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** The sidebar badge: unread messages over all the viewer's conversations. */
  async unreadTotal(viewer: MessagesViewer): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ total: number }[]>`
      SELECT COALESCE(sum(${UNREAD(viewer.userId)}), 0)::int AS total
      ${FROM} WHERE ${visibleTo(viewer)}`;
    return rows[0]?.total ?? 0;
  }

  /** Unread messages for one user in one conversation. */
  async unreadIn(conversationId: string, userId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT ${UNREAD(userId)} AS count
      FROM conversations c WHERE c.id = ${conversationId}::uuid`;
    return rows[0]?.count ?? 0;
  }

  async messageRow(id: string): Promise<MessageRow | null> {
    const rows = await this.prisma.$queryRaw<MessageRow[]>`
      SELECT m.id, m.body, m."senderId", m."createdAt", m."deletedAt",
             u."firstName" || ' ' || u."lastName" AS "senderName"
      FROM messages m JOIN users u ON u.id = m."senderId"
      WHERE m.id = ${id}::uuid`;
    return rows[0] ?? null;
  }

  /** Creates it, or returns the existing one (one per client or owner). */
  async open(
    record: { clientId: string } | { ownerId: string },
    db: DbClient,
  ): Promise<{ id: string; created: boolean }> {
    const existing = await db.conversation.findUnique({
      where: record,
      select: { id: true },
    });
    if (existing) return { id: existing.id, created: false };
    const created = await db.conversation.create({
      data: {
        ...record,
        type:
          'clientId' in record
            ? ConversationType.AGENT_CLIENT
            : ConversationType.AGENT_OWNER,
      },
      select: { id: true },
    });
    return { id: created.id, created: true };
  }

  /** Newest first; `before` is a message of this conversation (keyset). */
  async messages(
    conversationId: string,
    before: { createdAt: Date; id: string } | null,
    limit: number,
  ): Promise<MessageRow[]> {
    const cursor = before
      ? Prisma.sql`AND (m."createdAt", m.id) < (${before.createdAt}, ${before.id}::uuid)`
      : Prisma.empty;
    return this.prisma.$queryRaw<MessageRow[]>`
      SELECT m.id, m.body, m."senderId", m."createdAt", m."deletedAt",
             u."firstName" || ' ' || u."lastName" AS "senderName"
      FROM messages m JOIN users u ON u.id = m."senderId"
      WHERE m."conversationId" = ${conversationId}::uuid ${cursor}
      ORDER BY m."createdAt" DESC, m.id DESC
      LIMIT ${limit}`;
  }

  async findMessage(id: string) {
    return this.prisma.message.findUnique({
      where: { id },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        createdAt: true,
        deletedAt: true,
      },
    });
  }

  /** When a user last read the conversation (for "Seen"). */
  async lastReadAt(
    conversationId: string,
    userId: string | null,
  ): Promise<Date | null> {
    if (!userId) return null;
    const row = await this.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { lastReadAt: true },
    });
    return row?.lastReadAt ?? null;
  }

  async addMessage(
    conversationId: string,
    senderId: string,
    body: string,
    db: DbClient,
  ): Promise<string> {
    const message = await db.message.create({
      data: { conversationId, senderId, body },
      select: { id: true, createdAt: true },
    });
    await db.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: message.createdAt },
    });
    return message.id;
  }

  /** Read up to `at` (never moves back). */
  async markRead(
    conversationId: string,
    userId: string,
    at: Date,
    db: DbClient,
  ): Promise<void> {
    await db.$executeRaw`
      INSERT INTO conversation_participants ("conversationId", "userId", "lastReadAt")
      VALUES (${conversationId}::uuid, ${userId}::uuid, ${at})
      ON CONFLICT ("conversationId", "userId") DO UPDATE
      SET "lastReadAt" = GREATEST(conversation_participants."lastReadAt", EXCLUDED."lastReadAt")`;
  }

  /** False when it was deleted already (a concurrent delete). */
  async softDeleteMessage(
    id: string,
    at: Date,
    db: DbClient,
  ): Promise<boolean> {
    const { count } = await db.message.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: at },
    });
    return count === 1;
  }

  /**
   * §4: who has a message from the other side unread for over an hour
   * (sent within the look-back), per conversation, with the latest sender.
   */
  unreadReminders(olderThan: Date, since: Date) {
    return this.prisma.$queryRaw<
      { conversationId: string; userId: string; senderName: string }[]
    >`
      WITH sides AS (
        SELECT c.id AS "conversationId", ap."userId" AS "userId"
        ${FROM}
        WHERE COALESCE(cl."deletedAt", o."deletedAt") IS NULL AND ${ACTIVE('au')}
        UNION ALL
        SELECT c.id, COALESCE(cl."userId", o."userId")
        ${FROM}
        WHERE COALESCE(cl."deletedAt", o."deletedAt") IS NULL AND ${ACTIVE('pu')}
      )
      SELECT DISTINCT ON (s."conversationId", s."userId")
             s."conversationId", s."userId",
             u."firstName" || ' ' || u."lastName" AS "senderName"
      FROM sides s
      JOIN messages m ON m."conversationId" = s."conversationId"
        AND m."senderId" <> s."userId" AND m."deletedAt" IS NULL
        AND m."createdAt" < ${olderThan} AND m."createdAt" >= ${since}
      JOIN users u ON u.id = m."senderId"
      LEFT JOIN conversation_participants p
        ON p."conversationId" = s."conversationId" AND p."userId" = s."userId"
      WHERE p."lastReadAt" IS NULL OR m."createdAt" > p."lastReadAt"
      ORDER BY s."conversationId", s."userId", m."createdAt" DESC`;
  }
}
