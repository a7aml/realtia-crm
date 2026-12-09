import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  PrivacyRequestKind,
  PrivacyRequestStatus,
} from '../../generated/prisma/client.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PRIVACY_QUEUE } from '../../queues/queue.constants.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { enqueueCopy, notifyAdmins } from './privacy-notify.js';

const BATCH = 100;
const DAY_MS = 86_400_000;
/** pdpa.md §6: request rows are kept 24 months. */
export const PRIVACY_KEEP_MONTHS = 24;
/** pdpa.md §5: admins hear of an open request 7 days before it is due. */
export const DUE_SOON_DAYS = 7;
/** An access request still waiting after this was never queued: queue it. */
const STUCK_COPY_MINUTES = 30;

export interface MaintenanceResult {
  expiredFiles: number;
  deletedRows: number;
  reminders: number;
  requeued: number;
}

/** The daily privacy upkeep (pdpa.md §2, §5, §6). Every step is idempotent. */
@Injectable()
export class PrivacyMaintenance {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    @InjectQueue(PRIVACY_QUEUE) private readonly queue: Queue,
  ) {}

  async run(now: Date): Promise<MaintenanceResult> {
    return {
      expiredFiles: await this.expireFiles(now),
      deletedRows: await this.deleteOldRows(now),
      reminders: await this.remindDueSoon(now),
      requeued: await this.requeueStuckCopies(now),
    };
  }

  /** §2: copies are deleted 7 days after they are ready. */
  async expireFiles(now: Date): Promise<number> {
    let expired = 0;
    for (;;) {
      const due = await this.prisma.privacyRequest.findMany({
        where: { storageKey: { not: null }, fileExpiresAt: { lte: now } },
        select: { id: true, storageKey: true },
        take: BATCH,
      });
      if (due.length === 0) return expired;
      for (const row of due) {
        await this.storage.deletePrivateDocument(row.storageKey as string);
        const done = await this.prisma.privacyRequest.updateMany({
          where: { id: row.id, storageKey: row.storageKey },
          data: { storageKey: null },
        });
        expired += done.count;
      }
    }
  }

  /** §6: answered requests older than 24 months are deleted. */
  async deleteOldRows(now: Date): Promise<number> {
    const before = new Date(now);
    before.setUTCMonth(before.getUTCMonth() - PRIVACY_KEEP_MONTHS);
    const done = await this.prisma.privacyRequest.deleteMany({
      where: {
        createdAt: { lt: before },
        status: { not: PrivacyRequestStatus.PENDING },
        storageKey: null,
      },
    });
    return done.count;
  }

  /** §5: once per request, 7 days before its due date. */
  async remindDueSoon(now: Date): Promise<number> {
    const due = await this.prisma.privacyRequest.findMany({
      where: {
        status: PrivacyRequestStatus.PENDING,
        dueAt: { lte: new Date(now.getTime() + DUE_SOON_DAYS * DAY_MS) },
      },
      select: { id: true, dueAt: true },
    });
    for (const row of due) {
      await notifyAdmins(this.notifications, this.prisma, null, {
        title:
          row.dueAt <= now
            ? 'A personal data request is overdue'
            : 'A personal data request is due within 7 days',
        link: `/admin/privacy-requests/${row.id}`,
        dedupeKey: `privacy-due:${row.id}`,
      });
    }
    return due.length;
  }

  /** A copy whose job was lost (Redis down at request time) is queued again. */
  async requeueStuckCopies(now: Date): Promise<number> {
    const stuck = await this.prisma.privacyRequest.findMany({
      where: {
        kind: PrivacyRequestKind.ACCESS,
        status: PrivacyRequestStatus.PENDING,
        createdAt: {
          lt: new Date(now.getTime() - STUCK_COPY_MINUTES * 60_000),
        },
      },
      select: { id: true },
      take: BATCH,
    });
    for (const row of stuck) {
      await enqueueCopy(this.queue, row.id, null);
    }
    return stuck.length;
  }
}
