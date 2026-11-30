import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditLogRepository } from './audit-log.repository.js';
import { AuditLogService } from './audit-log.service.js';
import { AuditRetention } from './audit-retention.service.js';

/** Reading and pruning the audit log; shared by the API and the worker. */
@Module({
  imports: [PrismaModule],
  providers: [AuditLogRepository, AuditLogService, AuditRetention],
  exports: [AuditLogRepository, AuditLogService, AuditRetention],
})
export class AuditLogCoreModule {}
