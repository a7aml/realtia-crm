import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  PIPELINE_QUEUE,
  PipelineJobName,
  type ReassignJobData,
} from '../../queues/queue.constants.js';
import {
  changedCount,
  ContractLifecycleService,
} from '../contracts/contract-lifecycle.service.js';
import { AuditRetention } from '../audit-log/audit-retention.service.js';
import { DocumentPurge } from '../documents/document-purge.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { TaskReminders } from '../tasks/task-reminders.service.js';
import { MessageReminders } from '../messages/message-reminders.service.js';
import { OfferExpiryService } from '../offers/offer-expiry.service.js';
import { ReassignmentRunner } from '../reassignment/reassignment-runner.service.js';
import { totalOf } from '../reassignment/reassignment.types.js';

/**
 * Scheduled pipeline jobs (worker process only). One at a time: each job
 * sweeps the whole table and is idempotent, so overlap would only waste work.
 */
@Processor(PIPELINE_QUEUE, { concurrency: 1 })
export class PipelineProcessor extends WorkerHost {
  constructor(
    private readonly offers: OfferExpiryService,
    private readonly contracts: ContractLifecycleService,
    private readonly reassignment: ReassignmentRunner,
    private readonly auditRetention: AuditRetention,
    private readonly notifications: NotificationsService,
    private readonly documentPurge: DocumentPurge,
    private readonly taskReminders: TaskReminders,
    private readonly messageReminders: MessageReminders,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<number> {
    const correlationId = job.id ?? null;
    switch (job.name) {
      case PipelineJobName.EXPIRE_OFFERS:
        return this.offers.expireDue(new Date(), correlationId);
      case PipelineJobName.REASSIGN: {
        const data = job.data as Partial<ReassignJobData> | null;
        if (typeof data?.jobId !== 'string') {
          throw new Error('Invalid reassign job data');
        }
        const report = await this.reassignment.run(data.jobId);
        return totalOf(report);
      }
      case PipelineJobName.CONTRACT_LIFECYCLE: {
        const result = await this.contracts.run(new Date(), correlationId);
        return changedCount(result);
      }
      case PipelineJobName.AUDIT_RETENTION:
        return this.auditRetention.run(new Date());
      case PipelineJobName.NOTIFICATION_RETENTION:
        return this.notifications.deleteExpired(new Date());
      case PipelineJobName.DOCUMENT_PURGE:
        return this.documentPurge.run(new Date());
      case PipelineJobName.TASK_REMINDERS:
        return this.taskReminders.run(new Date());
      case PipelineJobName.MESSAGE_REMINDERS:
        return this.messageReminders.run(new Date());
      default:
        throw new Error(`Unknown pipeline job: ${job.name}`);
    }
  }
}
