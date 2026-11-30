import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AgencySettingsService } from './agency-settings.service.js';

/** The settings service, for the API (deals, reports) and the worker. */
@Module({
  imports: [PrismaModule, AuditModule],
  providers: [AgencySettingsService],
  exports: [AgencySettingsService],
})
export class SettingsCoreModule {}
