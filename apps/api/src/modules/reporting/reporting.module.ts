import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { ReportRowsRepository } from './report-rows.repository.js';
import { ReportingRepository } from './reporting.repository.js';

/** The shared reporting queries: dashboard, reports and CSV exports. */
@Module({
  imports: [PrismaModule],
  providers: [ReportingRepository, ReportRowsRepository],
  exports: [ReportingRepository, ReportRowsRepository],
})
export class ReportingModule {}
