import { Injectable, Logger } from '@nestjs/common';
import { StorageService } from '../../common/storage/storage.service.js';
import { DocumentsRepository } from './documents.repository.js';
import { RESTORE_WINDOW_DAYS } from './documents.types.js';

const DAY_MS = 86_400_000;
const BATCH_SIZE = 100;

/**
 * documents.md §4: 30 days after a delete, the file leaves storage and the
 * row goes. The file is removed first, so a retry finds the row again; a
 * file that is already gone counts as removed (idempotent).
 */
@Injectable()
export class DocumentPurge {
  private readonly logger = new Logger(DocumentPurge.name);

  constructor(
    private readonly documents: DocumentsRepository,
    private readonly storage: StorageService,
  ) {}

  /** The number of documents removed; throws if any failed (to retry). */
  async run(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - RESTORE_WINDOW_DAYS * DAY_MS);
    let removed = 0;
    let failed = 0;
    let afterId: string | null = null;
    for (;;) {
      const batch = await this.documents.purgeable(cutoff, afterId, BATCH_SIZE);
      for (const row of batch) {
        try {
          await this.storage.deletePrivateDocument(row.storageKey);
          await this.documents.hardDelete(row.id);
          removed += 1;
        } catch (error) {
          failed += 1;
          this.logger.warn('Document purge failed', {
            documentId: row.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      if (batch.length < BATCH_SIZE) break;
      afterId = batch.at(-1)!.id;
    }
    if (failed > 0) {
      throw new Error(`${failed} deleted documents could not be purged`);
    }
    return removed;
  }
}
