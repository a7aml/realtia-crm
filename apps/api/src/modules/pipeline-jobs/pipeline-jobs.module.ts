import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PIPELINE_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuditLogCoreModule } from '../audit-log/audit-log-core.module.js';
import { DocumentsCoreModule } from '../documents/documents-core.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { TasksCoreModule } from '../tasks/tasks-core.module.js';
import { MessagesCoreModule } from '../messages/messages-core.module.js';
import { ContractLifecycleService } from '../contracts/contract-lifecycle.service.js';
import { OfferExpiryService } from '../offers/offer-expiry.service.js';
import { ReassignmentCoreModule } from '../reassignment/reassignment-core.module.js';
import { PipelineProcessor } from './pipeline.processor.js';
import { PipelineScheduler } from './pipeline.scheduler.js';

/** The worker's pipeline jobs: schedules and their processor. */
@Module({
  imports: [
    PrismaModule,
    AuditModule,
    QueuesModule,
    BullModule.registerQueue({ name: PIPELINE_QUEUE }),
    ReassignmentCoreModule,
    AuditLogCoreModule,
    NotificationsCoreModule,
    DocumentsCoreModule,
    TasksCoreModule,
    MessagesCoreModule,
  ],
  providers: [
    OfferExpiryService,
    ContractLifecycleService,
    PipelineProcessor,
    PipelineScheduler,
  ],
})
export class PipelineJobsModule {}
