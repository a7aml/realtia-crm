import { Injectable } from '@nestjs/common';
import {
  type NotificationType,
  Prisma,
  UserStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { afterCommit, type DbClient } from '../../prisma/transaction-runner.js';
import { NotificationSignals } from './notification-signals.js';
import { notificationErrors } from './notifications.errors.js';

export interface NewNotification {
  userId: string;
  /** Who made the change; never notified about it (§1). Null for jobs. */
  actorId: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  /** A page inside the app, e.g. /deals/<id>. */
  link: string | null;
  /** The same key for the same user is stored once (decisions). */
  dedupeKey?: string | null;
}

export interface NotificationView {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface DealAgent {
  userId: string;
  dealId: string;
  propertyTitle: string;
}

const VIEW_SELECT = {
  id: true,
  type: true,
  title: true,
  body: true,
  link: true,
  readAt: true,
  createdAt: true,
} as const;

const DAY_MS = 86_400_000;
const RETENTION_BATCH = 5_000;

/** In-app notifications (docs/business/notifications.md). */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly signals: NotificationSignals,
  ) {}

  /**
   * Creates a notification in the caller's transaction (§1), so a rolled
   * back change never notifies; the user's tabs hear of it after commit.
   * Skipped for the actor themselves and for users who are not active.
   */
  async notify(db: DbClient, input: NewNotification): Promise<void> {
    if (input.userId === input.actorId) return;
    const user = await db.user.findFirst({
      where: { id: input.userId, status: UserStatus.ACTIVE, deletedAt: null },
      select: { id: true },
    });
    if (!user) return;
    const created = await db.notification.createMany({
      data: [
        {
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          link: input.link,
          dedupeKey: input.dedupeKey ?? null,
        },
      ],
      skipDuplicates: true,
    });
    if (created.count > 0) {
      afterCommit(db, () => this.signals.changed(input.userId));
    }
  }

  /**
   * client-portal.md §4: a client hears of their viewings through their
   * linked portal login (none: nobody to tell).
   */
  async notifyClient(
    db: DbClient,
    input: {
      clientId: string;
      actorId: string | null;
      type: NotificationType;
      title: string;
      link: string;
    },
  ): Promise<void> {
    const client = await db.client.findUnique({
      where: { id: input.clientId },
      select: { userId: true },
    });
    if (!client?.userId) return;
    await this.notify(db, {
      userId: client.userId,
      actorId: input.actorId,
      type: input.type,
      title: input.title,
      link: input.link,
    });
  }

  /**
   * client-portal.md §4: the deal's client hears of offers and the
   * contract, through their linked portal login (none: nobody to tell).
   */
  async notifyDealClient(
    db: DbClient,
    input: {
      dealId: string;
      actorId: string | null;
      type: NotificationType;
      title: (propertyTitle: string) => string;
      dedupeKey?: string;
    },
  ): Promise<void> {
    const [deal] = await db.$queryRaw<
      { userId: string | null; propertyTitle: string }[]
    >`
      SELECT c."userId", p.title AS "propertyTitle"
      FROM deals d
      JOIN clients c ON c.id = d."clientId"
      JOIN properties p ON p.id = d."propertyId"
      WHERE d.id = ${input.dealId}::uuid`;
    if (!deal?.userId) return;
    await this.notify(db, {
      userId: deal.userId,
      actorId: input.actorId,
      type: input.type,
      title: input.title(deal.propertyTitle),
      link: `/portal/deals/${input.dealId}`,
      dedupeKey: input.dedupeKey ?? null,
    });
  }

  /**
   * owner-portal.md §4: the property's owner hears through their linked
   * portal login (none, or a deleted owner or property: nobody to tell).
   */
  async notifyPropertyOwner(
    db: DbClient,
    input: {
      propertyId: string;
      actorId: string | null;
      type: NotificationType;
      title: (propertyTitle: string) => string;
      link?: string;
      dedupeKey?: string;
    },
  ): Promise<void> {
    const [row] = await db.$queryRaw<
      { userId: string | null; propertyTitle: string }[]
    >`
      SELECT o."userId", p.title AS "propertyTitle"
      FROM properties p JOIN owners o ON o.id = p."ownerId"
      WHERE p.id = ${input.propertyId}::uuid
        AND p."deletedAt" IS NULL AND o."deletedAt" IS NULL`;
    if (!row?.userId) return;
    await this.notify(db, {
      userId: row.userId,
      actorId: input.actorId,
      type: input.type,
      title: input.title(row.propertyTitle),
      link: input.link ?? `/owner/properties/${input.propertyId}`,
      dedupeKey: input.dedupeKey ?? null,
    });
  }

  /** owner-portal.md §4: offers and contracts on the owner's property. */
  async notifyDealOwner(
    db: DbClient,
    input: {
      dealId: string;
      actorId: string | null;
      type: NotificationType;
      title: (propertyTitle: string) => string;
      dedupeKey?: string;
    },
  ): Promise<void> {
    const [deal] = await db.$queryRaw<{ propertyId: string }[]>`
      SELECT "propertyId" FROM deals WHERE id = ${input.dealId}::uuid`;
    if (!deal) return;
    await this.notifyPropertyOwner(db, {
      propertyId: deal.propertyId,
      actorId: input.actorId,
      type: input.type,
      title: input.title,
      dedupeKey: input.dedupeKey,
    });
  }

  /** The agent of a deal, with the listing title, for deal notifications. */
  async dealAgent(db: DbClient, dealId: string): Promise<DealAgent | null> {
    const [row] = await db.$queryRaw<DealAgent[]>`
      SELECT a."userId", d.id AS "dealId", p.title AS "propertyTitle"
      FROM deals d JOIN agent_profiles a ON a.id = d."agentId"
      JOIN properties p ON p.id = d."propertyId"
      WHERE d.id = ${dealId}::uuid`;
    return row ?? null;
  }

  /** §4: newest first; the cursor is the last id seen. */
  async list(
    userId: string,
    unreadOnly: boolean,
    after: string | null,
    limit: number,
  ): Promise<{ items: NotificationView[]; nextCursor: string | null }> {
    const cursor = after
      ? await this.prisma.notification.findFirst({
          where: { id: after, userId },
          select: { createdAt: true, id: true },
        })
      : null;
    if (after && !cursor) throw notificationErrors.cursorInvalid();
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly && { readAt: null }),
        ...(cursor && {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: VIEW_SELECT,
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map(toView),
      nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  /** Someone else's notification is "not found". Idempotent. */
  async markRead(userId: string, id: string): Promise<NotificationView> {
    const found = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { readAt: true },
    });
    if (!found) throw notificationErrors.notFound();
    if (!found.readAt) {
      await this.prisma.notification.updateMany({
        where: { id, readAt: null },
        data: { readAt: new Date() },
      });
      // Other tabs update their count too.
      await this.signals.changed(userId);
    }
    return toView(
      await this.prisma.notification.findUniqueOrThrow({
        where: { id },
        select: VIEW_SELECT,
      }),
    );
  }

  async markAllRead(userId: string): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (count > 0) await this.signals.changed(userId);
    return count;
  }

  /**
   * §5: read notifications after 90 days, any after 180 days. Batched and
   * idempotent.
   */
  async deleteExpired(now: Date): Promise<number> {
    const readBefore = new Date(now.getTime() - 90 * DAY_MS);
    const anyBefore = new Date(now.getTime() - 180 * DAY_MS);
    let deleted = 0;
    for (;;) {
      const count = await this.prisma.$executeRaw(Prisma.sql`
        DELETE FROM notifications WHERE id IN (
          SELECT id FROM notifications
          WHERE ("readAt" IS NOT NULL AND "createdAt" < ${readBefore})
             OR "createdAt" < ${anyBefore}
          LIMIT ${RETENTION_BATCH})`);
      deleted += count;
      if (count < RETENTION_BATCH) return deleted;
    }
  }
}

function toView(row: {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationView {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
