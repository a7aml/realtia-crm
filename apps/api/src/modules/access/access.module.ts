import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessRepository } from './access.repository.js';
import { AccessService } from './access.service.js';

/** Record scopes for the CRM modules (clients, owners, properties, viewings). */
@Module({
  imports: [PrismaModule],
  providers: [AccessService, AccessRepository],
  exports: [AccessService],
})
export class AccessModule {}
