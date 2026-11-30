import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AgentsModule } from '../agents/agents.module.js';
import { ReportingModule } from '../reporting/reporting.module.js';
import { AdminDashboardSectionsRepository } from './admin-dashboard-sections.repository.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminDashboardService } from './admin-dashboard.service.js';

@Module({
  imports: [PrismaModule, AgentsModule, ReportingModule],
  controllers: [AdminDashboardController],
  providers: [AdminDashboardService, AdminDashboardSectionsRepository],
})
export class AdminDashboardModule {}
