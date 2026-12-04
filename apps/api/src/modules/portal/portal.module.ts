import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { ClientsModule } from '../clients/clients.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { ViewingsModule } from '../viewings/viewings.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import {
  ClientSavedListingsController,
  PortalController,
  PublicListingsController,
} from './portal.controller.js';
import { PortalRepository } from './portal.repository.js';
import { PortalService } from './portal.service.js';

/** The client portal (docs/business/client-portal.md), part 1. */
@Module({
  imports: [
    PrismaModule,
    AccessModule,
    ClientsModule,
    PropertiesModule,
    ViewingsModule,
    DocumentsModule,
    AuditModule,
  ],
  controllers: [
    PublicListingsController,
    PortalController,
    ClientSavedListingsController,
  ],
  providers: [PortalService, PortalRepository],
})
export class PortalModule {}
