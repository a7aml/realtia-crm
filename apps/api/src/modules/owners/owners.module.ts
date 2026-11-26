import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { OwnersQueryRepository } from './owners-query.repository.js';
import { OwnersController } from './owners.controller.js';
import { OwnersRepository } from './owners.repository.js';
import { OwnersService } from './owners.service.js';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule],
  controllers: [OwnersController],
  providers: [OwnersService, OwnersRepository, OwnersQueryRepository],
  // Properties checks and holds the owner it attaches a listing to.
  exports: [OwnersService],
})
export class OwnersModule {}
