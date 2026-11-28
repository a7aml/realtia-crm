import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { LeadSourcesController } from './lead-sources.controller.js';
import { LeadSourcesRepository } from './lead-sources.repository.js';
import { LeadSourcesService } from './lead-sources.service.js';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [LeadSourcesController],
  providers: [LeadSourcesService, LeadSourcesRepository],
  // Clients checks a chosen source is still offered.
  exports: [LeadSourcesService],
})
export class LeadSourcesModule {}
