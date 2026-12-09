import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PRIVACY_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { PrivacyCopyBuilder } from './privacy-copy.builder.js';
import { PrivacyMaintenance } from './privacy-maintenance.service.js';

/** The privacy jobs' work, run by the worker (StorageModule is global). */
@Module({
  imports: [
    PrismaModule,
    AuditModule,
    NotificationsCoreModule,
    QueuesModule,
    BullModule.registerQueue({ name: PRIVACY_QUEUE }),
  ],
  providers: [PrivacyCopyBuilder, PrivacyMaintenance],
  exports: [PrivacyCopyBuilder, PrivacyMaintenance],
})
export class PrivacyCoreModule {}
