import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { CommissionsController } from './commissions.controller.js';
import { CommissionsRepository } from './commissions.repository.js';
import { CommissionsService } from './commissions.service.js';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule, NotificationsCoreModule],
  controllers: [CommissionsController],
  providers: [CommissionsService, CommissionsRepository],
})
export class CommissionsModule {}
