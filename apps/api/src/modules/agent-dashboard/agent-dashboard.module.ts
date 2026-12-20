import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AgentDashboardController } from './agent-dashboard.controller.js';
import { AgentDashboardService } from './agent-dashboard.service.js';
import { AgentFiguresRepository } from './agent-figures.repository.js';
import { AgentListsRepository } from './agent-lists.repository.js';

@Module({
  imports: [PrismaModule, AccessModule],
  controllers: [AgentDashboardController],
  providers: [
    AgentDashboardService,
    AgentFiguresRepository,
    AgentListsRepository,
  ],
  // The AI assistant reads the agent's day (ai-assistant.md §2).
  exports: [AgentDashboardService],
})
export class AgentDashboardModule {}
