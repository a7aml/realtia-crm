import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { StorageService } from '../../common/storage/storage.service.js';
import {
  type BuildCopyJobData,
  type DeleteFilesJobData,
  PRIVACY_QUEUE,
  PrivacyJobName,
} from '../../queues/queue.constants.js';
import { PrivacyCopyBuilder } from './privacy-copy.builder.js';
import { PrivacyMaintenance } from './privacy-maintenance.service.js';

/** Personal data request jobs (worker only, pdpa.md). */
@Processor(PRIVACY_QUEUE, { concurrency: 2 })
export class PrivacyProcessor extends WorkerHost {
  constructor(
    private readonly builder: PrivacyCopyBuilder,
    private readonly maintenance: PrivacyMaintenance,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<unknown> {
    switch (job.name) {
      case PrivacyJobName.BUILD_COPY: {
        const data = job.data as Partial<BuildCopyJobData> | null;
        if (typeof data?.requestId !== 'string') {
          throw new Error('Invalid privacy copy job data');
        }
        const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
        return this.builder.build(
          data.requestId,
          lastAttempt,
          data.meta?.correlationId ?? null,
        );
      }
      case PrivacyJobName.DELETE_FILES: {
        const data = job.data as Partial<DeleteFilesJobData> | null;
        if (!Array.isArray(data?.storageKeys)) {
          throw new Error('Invalid privacy delete job data');
        }
        // Idempotent: deleting a missing file succeeds, so a retry is safe.
        for (const key of data.storageKeys) {
          if (typeof key === 'string') {
            await this.storage.deletePrivateDocument(key);
          }
        }
        return data.storageKeys.length;
      }
      case PrivacyJobName.MAINTENANCE:
        return this.maintenance.run(new Date());
      default:
        throw new Error(`Unknown privacy job: ${job.name}`);
    }
  }
}
