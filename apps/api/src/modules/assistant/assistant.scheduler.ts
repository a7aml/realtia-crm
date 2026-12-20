import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  ASSISTANT_CLEANUP_CRON,
  ASSISTANT_QUEUE,
  AssistantJobName,
} from '../../queues/queue.constants.js';

/** Registers the daily 30-day cleanup (an upsert by id). */
@Injectable()
export class AssistantScheduler implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(ASSISTANT_QUEUE) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      AssistantJobName.CLEANUP,
      { pattern: ASSISTANT_CLEANUP_CRON, tz: this.config.agency.timeZone },
      { name: AssistantJobName.CLEANUP, data: {} },
    );
  }
}
