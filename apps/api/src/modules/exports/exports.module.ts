import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { EXPORTS_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuditLogCoreModule } from '../audit-log/audit-log-core.module.js';
import { ReportsCoreModule } from '../reports/reports-core.module.js';
import { ExportsController } from './exports.controller.js';
import { ExportsService } from './exports.service.js';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    ReportsCoreModule,
    AuditLogCoreModule,
    QueuesModule,
    BullModule.registerQueue({ name: EXPORTS_QUEUE }),
  ],
  controllers: [ExportsController],
  providers: [ExportsService],
})
export class ExportsModule {}
