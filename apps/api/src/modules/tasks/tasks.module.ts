import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { TasksController } from './tasks.controller.js';
import { TasksCoreModule } from './tasks-core.module.js';
import { TasksService } from './tasks.service.js';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule, TasksCoreModule],
  controllers: [TasksController],
  providers: [TasksService],
  // The AI assistant creates tasks for the agent (ai-assistant.md §2).
  exports: [TasksService],
})
export class TasksModule {}
