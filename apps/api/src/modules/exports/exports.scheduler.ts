import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  EXPORT_CLEANUP_CRON,
  EXPORTS_QUEUE,
  ExportJobName,
} from '../../queues/queue.constants.js';

/** Registers the daily cleanup of expired export files (an upsert by id). */
@Injectable()
export class ExportsScheduler implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(EXPORTS_QUEUE) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      ExportJobName.CLEANUP,
      { pattern: EXPORT_CLEANUP_CRON, tz: this.config.agency.timeZone },
      { name: ExportJobName.CLEANUP, data: {} },
    );
  }
}
