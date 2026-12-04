import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { OwnerPortalController } from './owner-portal.controller.js';
import { OwnerPortalRepository } from './owner-portal.repository.js';
import { OwnerPortalService } from './owner-portal.service.js';

/** The owner portal (docs/business/owner-portal.md). */
@Module({
  imports: [PrismaModule, PropertiesModule, DocumentsModule, AuditModule],
  controllers: [OwnerPortalController],
  providers: [OwnerPortalService, OwnerPortalRepository],
})
export class OwnerPortalModule {}
