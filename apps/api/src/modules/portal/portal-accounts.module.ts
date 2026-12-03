import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { ClientSignUp } from './client-sign-up.service.js';

/** The client record made at sign-up (client-portal.md §1); used by auth. */
@Module({
  imports: [PrismaModule, AuditModule],
  providers: [ClientSignUp],
  exports: [ClientSignUp],
})
export class PortalAccountsModule {}
