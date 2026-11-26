import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  type DeleteAssetJobData,
  MEDIA_QUEUE,
  MediaJobName,
} from '../../../queues/queue.constants.js';
import { StorageService } from '../storage.service.js';

// Each job is one short API call; a few at a time respects provider limits.
const CONCURRENCY = 5;

function isDeleteAssetData(data: unknown): data is DeleteAssetJobData {
  if (typeof data !== 'object' || data === null) return false;
  return (
    'storageKey' in data &&
    typeof data.storageKey === 'string' &&
    data.storageKey.length > 0
  );
}

/** Runs in the worker process only (src/worker.ts). */
@Processor(MEDIA_QUEUE, { concurrency: CONCURRENCY })
export class MediaProcessor extends WorkerHost {
  private readonly logger = new Logger(MediaProcessor.name);

  constructor(private readonly storage: StorageService) {
    super();
  }

  async process(job: Job<unknown>): Promise<void> {
    if (job.name !== MediaJobName.DELETE_ASSET) {
      throw new Error(`Unknown media job: ${job.name}`);
    }
    if (!isDeleteAssetData(job.data)) {
      throw new Error('Invalid delete-asset job data');
    }
    const { storageKey, meta } = job.data;
    // Deleting a missing asset succeeds, so a retried job is harmless.
    await this.storage.deleteAsset(storageKey);
    this.logger.log(
      { jobId: job.id, correlationId: meta?.correlationId ?? null },
      'Storage asset deleted',
    );
  }
}
