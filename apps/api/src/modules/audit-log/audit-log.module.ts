import { Module } from '@nestjs/common';
import { AuditLogController } from './audit-log.controller.js';
import { AuditLogCoreModule } from './audit-log-core.module.js';

@Module({
  imports: [AuditLogCoreModule],
  controllers: [AuditLogController],
})
export class AuditLogModule {}
