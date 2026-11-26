import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AgentsModule } from '../agents/agents.module.js';
import { AdminDashboardSectionsRepository } from './admin-dashboard-sections.repository.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminDashboardRepository } from './admin-dashboard.repository.js';
import { AdminDashboardService } from './admin-dashboard.service.js';

@Module({
  imports: [PrismaModule, AgentsModule],
  controllers: [AdminDashboardController],
  providers: [
    AdminDashboardService,
    AdminDashboardRepository,
    AdminDashboardSectionsRepository,
  ],
})
export class AdminDashboardModule {}
