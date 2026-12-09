import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  PRIVACY_MAINTENANCE_CRON,
  PRIVACY_QUEUE,
  PrivacyJobName,
} from '../../queues/queue.constants.js';

/** Registers the daily privacy upkeep (an upsert by id). */
@Injectable()
export class PrivacyScheduler implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(PRIVACY_QUEUE) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      PrivacyJobName.MAINTENANCE,
      { pattern: PRIVACY_MAINTENANCE_CRON, tz: this.config.agency.timeZone },
      { name: PrivacyJobName.MAINTENANCE, data: {} },
    );
  }
}
