import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AgentsQueryRepository } from './agents-query.repository.js';
import { AgentsController } from './agents.controller.js';
import { AgentsRepository } from './agents.repository.js';
import { AgentsService } from './agents.service.js';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule],
  controllers: [AgentsController],
  providers: [AgentsService, AgentsRepository, AgentsQueryRepository],
  // The dashboard resolves its agent filter through AgentsService.
  exports: [AgentsService],
})
export class AgentsModule {}
