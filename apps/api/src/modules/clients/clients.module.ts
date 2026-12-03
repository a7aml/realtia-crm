import { Module } from '@nestjs/common';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { LeadSourcesModule } from '../lead-sources/lead-sources.module.js';
import { ClientsQueryRepository } from './clients-query.repository.js';
import { ClientsController } from './clients.controller.js';
import { ClientsRepository } from './clients.repository.js';
import { ClientsService } from './clients.service.js';

@Module({
  imports: [
    PrismaModule,
    AccessModule,
    AuditModule,
    LeadSourcesModule,
    NotificationsCoreModule,
  ],
  controllers: [ClientsController],
  providers: [ClientsService, ClientsRepository, ClientsQueryRepository],
  // Viewings holds the client and activates a lead in its transaction.
  exports: [ClientsService],
})
export class ClientsModule {}
