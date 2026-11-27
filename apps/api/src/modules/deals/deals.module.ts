import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { ClientsModule } from '../clients/clients.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { DealEvents } from './deal-events.service.js';
import { DealsController } from './deals.controller.js';
import { DealsRepository } from './deals.repository.js';
import { DealsService } from './deals.service.js';

@Module({
  imports: [
    PrismaModule,
    AccessModule,
    AuditModule,
    ClientsModule,
    PropertiesModule,
  ],
  controllers: [DealsController],
  providers: [DealsService, DealsRepository, DealEvents],
  // Viewings, offers and contracts move deals through these events.
  exports: [DealEvents],
})
export class DealsModule {}
