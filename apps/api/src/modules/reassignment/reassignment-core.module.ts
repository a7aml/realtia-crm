import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { ReassignmentEngine } from './reassignment-engine.service.js';
import { ReassignmentRepository } from './reassignment.repository.js';
import { ReassignmentRunner } from './reassignment-runner.service.js';

/** The engine and job runner, shared by the API and the worker. */
@Module({
  imports: [PrismaModule, AuditModule, NotificationsCoreModule],
  providers: [ReassignmentRepository, ReassignmentEngine, ReassignmentRunner],
  exports: [ReassignmentRepository, ReassignmentEngine, ReassignmentRunner],
})
export class ReassignmentCoreModule {}
