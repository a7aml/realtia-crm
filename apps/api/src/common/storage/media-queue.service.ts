import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  type DeleteAssetJobData,
  MEDIA_QUEUE,
  MediaJobName,
} from '../../queues/queue.constants.js';

/** Enqueues storage work so it never runs inside an HTTP request. */
@Injectable()
export class MediaQueueService {
  constructor(@InjectQueue(MEDIA_QUEUE) private readonly queue: Queue) {}

  /**
   * The job id is derived from the key, so enqueueing the same deletion
   * twice queues one job (BullMQ ids cannot contain ":").
   */
  async enqueueAssetDeletion(
    storageKey: string,
    correlationId: string | null,
  ): Promise<void> {
    const data: DeleteAssetJobData = { storageKey, meta: { correlationId } };
    await this.queue.add(MediaJobName.DELETE_ASSET, data, {
      jobId: `${MediaJobName.DELETE_ASSET}-${storageKey.replaceAll(':', '_')}`,
    });
  }
}
