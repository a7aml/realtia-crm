import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { DocumentPurge } from './document-purge.service.js';
import { DocumentsRepository } from './documents.repository.js';

/** Documents data and the daily purge; shared by the API and the worker. */
@Module({
  imports: [PrismaModule],
  providers: [DocumentsRepository, DocumentPurge],
  exports: [DocumentsRepository, DocumentPurge],
})
export class DocumentsCoreModule {}
