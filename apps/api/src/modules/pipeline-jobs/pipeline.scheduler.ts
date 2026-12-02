import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  AUDIT_RETENTION_CRON,
  NOTIFICATION_RETENTION_CRON,
  DOCUMENT_PURGE_CRON,
  TASK_REMINDERS_CRON,
  MESSAGE_REMINDERS_EVERY_MS,
  CONTRACT_LIFECYCLE_CRON,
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
  constructor(
    @InjectQueue(PIPELINE_QUEUE) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      PipelineJobName.EXPIRE_OFFERS,
      { every: EXPIRE_OFFERS_EVERY_MS },
      { name: PipelineJobName.EXPIRE_OFFERS, data: {} },
    );
    await this.queue.upsertJobScheduler(
      PipelineJobName.CONTRACT_LIFECYCLE,
      { pattern: CONTRACT_LIFECYCLE_CRON, tz: this.config.agency.timeZone },
      { name: PipelineJobName.CONTRACT_LIFECYCLE, data: {} },
    );
    await this.queue.upsertJobScheduler(
      PipelineJobName.AUDIT_RETENTION,
      { pattern: AUDIT_RETENTION_CRON, tz: this.config.agency.timeZone },
      { name: PipelineJobName.AUDIT_RETENTION, data: {} },
    );
    await this.queue.upsertJobScheduler(
      PipelineJobName.NOTIFICATION_RETENTION,
      { pattern: NOTIFICATION_RETENTION_CRON, tz: this.config.agency.timeZone },
      { name: PipelineJobName.NOTIFICATION_RETENTION, data: {} },
    );
    await this.queue.upsertJobScheduler(
      PipelineJobName.DOCUMENT_PURGE,
      { pattern: DOCUMENT_PURGE_CRON, tz: this.config.agency.timeZone },
      { name: PipelineJobName.DOCUMENT_PURGE, data: {} },
    );
    await this.queue.upsertJobScheduler(
      PipelineJobName.TASK_REMINDERS,
      { pattern: TASK_REMINDERS_CRON, tz: this.config.agency.timeZone },
      { name: PipelineJobName.TASK_REMINDERS, data: {} },
    );
    await this.queue.upsertJobScheduler(
      PipelineJobName.MESSAGE_REMINDERS,
      { every: MESSAGE_REMINDERS_EVERY_MS },
      { name: PipelineJobName.MESSAGE_REMINDERS, data: {} },
    );
  }
}
