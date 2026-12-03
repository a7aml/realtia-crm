import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { ClientsModule } from '../clients/clients.module.js';
import { DealsModule } from '../deals/deals.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { ViewingsController } from './viewings.controller.js';
import { ViewingsRepository } from './viewings.repository.js';
import { ViewingsService } from './viewings.service.js';

@Module({
  imports: [
    PrismaModule,
    AccessModule,
    AuditModule,
    ClientsModule,
    PropertiesModule,
    DealsModule,
    NotificationsCoreModule,
  ],
  controllers: [ViewingsController],
  providers: [ViewingsService, ViewingsRepository],
  // The client portal requests and cancels viewings (client-portal.md §3).
  exports: [ViewingsService],
})
export class ViewingsModule {}
