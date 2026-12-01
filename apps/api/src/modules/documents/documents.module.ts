import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsCoreModule } from './documents-core.module.js';
import { DocumentsService } from './documents.service.js';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule, DocumentsCoreModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
})
export class DocumentsModule {}
