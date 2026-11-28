import { Injectable } from '@nestjs/common';
import { ExportStatus } from '../../generated/prisma/client.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const CLEANUP_BATCH = 100;

/**
 * reports.md §4: files of ready exports past their expiry are deleted and
 * the export marked EXPIRED. Idempotent: deleting a missing file succeeds,
 * and only READY exports are picked up.
 */
@Injectable()
export class ExportCleanup {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async run(now: Date): Promise<number> {
    let expired = 0;
    for (;;) {
      const due = await this.prisma.export.findMany({
        where: { status: ExportStatus.READY, expiresAt: { lte: now } },
        select: { id: true, storageKey: true },
        orderBy: { expiresAt: 'asc' },
        take: CLEANUP_BATCH,
      });
      if (due.length === 0) return expired;
      for (const row of due) {
        if (row.storageKey) {
          await this.storage.deletePrivateDocument(row.storageKey);
        }
        const done = await this.prisma.export.updateMany({
          where: { id: row.id, status: ExportStatus.READY },
          data: { status: ExportStatus.EXPIRED, storageKey: null },
        });
        expired += done.count;
      }
    }
  }
}
