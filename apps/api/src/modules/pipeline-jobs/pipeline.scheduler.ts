import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  EXPIRE_OFFERS_EVERY_MS,
  PIPELINE_QUEUE,
  PipelineJobName,
} from '../../queues/queue.constants.js';

/**
 * Registers the repeatable pipeline jobs when the worker starts. A job
 * scheduler is an upsert keyed by its id, so every worker instance and every
 * restart keeps exactly one schedule per job.
 */
@Injectable()
export class PipelineScheduler implements OnApplicationBootstrap {
  constructor(@InjectQueue(PIPELINE_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      PipelineJobName.EXPIRE_OFFERS,
      { every: EXPIRE_OFFERS_EVERY_MS },
      { name: PipelineJobName.EXPIRE_OFFERS, data: {} },
    );
  }
}
