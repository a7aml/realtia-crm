import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { ActivitiesController } from './activities.controller.js';
import { ActivitiesRepository } from './activities.repository.js';
import { ActivitiesService } from './activities.service.js';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule],
  controllers: [ActivitiesController],
  providers: [ActivitiesService, ActivitiesRepository],
  // The AI assistant logs notes for the agent (ai-assistant.md §2).
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
