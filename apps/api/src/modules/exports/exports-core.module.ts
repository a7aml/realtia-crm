import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditLogCoreModule } from '../audit-log/audit-log-core.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { ReportsCoreModule } from '../reports/reports-core.module.js';
import { ExportBuilder } from './export-builder.service.js';
import { ExportCleanup } from './export-cleanup.service.js';

/** The export job's work, run by the worker (StorageModule is global). */
@Module({
  imports: [
    PrismaModule,
    ReportsCoreModule,
    AuditLogCoreModule,
    NotificationsCoreModule,
  ],
  providers: [ExportBuilder, ExportCleanup],
  exports: [ExportBuilder, ExportCleanup],
})
export class ExportsCoreModule {}
