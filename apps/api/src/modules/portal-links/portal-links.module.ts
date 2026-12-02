import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import {
  ClientPortalLoginController,
  OwnerPortalLoginController,
} from './portal-links.controller.js';
import { PortalLinksService } from './portal-links.service.js';

/** Linking portal logins to clients and owners (messages.md §2). */
@Module({
  imports: [PrismaModule, AccessModule, AuditModule],
  controllers: [ClientPortalLoginController, OwnerPortalLoginController],
  providers: [PortalLinksService],
})
export class PortalLinksModule {}
