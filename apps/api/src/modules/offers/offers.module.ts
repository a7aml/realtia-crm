import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { DealsModule } from '../deals/deals.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { OffersController } from './offers.controller.js';
import { OffersRepository } from './offers.repository.js';
import { OffersService } from './offers.service.js';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    DealsModule,
    PropertiesModule,
    NotificationsCoreModule,
  ],
  controllers: [OffersController],
  providers: [OffersService, OffersRepository],
})
export class OffersModule {}
