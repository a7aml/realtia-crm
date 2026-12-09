import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PRIVACY_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { PrivacyAdminController } from './privacy-admin.controller.js';
import { PrivacyErasureService } from './privacy-erasure.service.js';
import { PrivacyController } from './privacy.controller.js';
import { PrivacyService } from './privacy.service.js';

/** Personal data requests (pdpa.md). The jobs run in the worker. */
@Module({
  imports: [
    PrismaModule,
    AuditModule,
    NotificationsCoreModule,
    QueuesModule,
    BullModule.registerQueue({ name: PRIVACY_QUEUE }),
  ],
  controllers: [PrivacyController, PrivacyAdminController],
  providers: [PrivacyService, PrivacyErasureService],
})
export class PrivacyModule {}
