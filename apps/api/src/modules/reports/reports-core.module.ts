import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { ReportingModule } from '../reporting/reporting.module.js';
import { SettingsCoreModule } from '../settings/settings-core.module.js';
import { ReportContextService } from './report-context.service.js';

/**
 * Report scope and data, shared by the API (screens) and the worker (CSV
 * export job), which re-checks scope with the same service.
 */
@Module({
  imports: [PrismaModule, ReportingModule, SettingsCoreModule],
  providers: [ReportContextService],
  exports: [ReportingModule, ReportContextService],
})
export class ReportsCoreModule {}
