import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { OwnersModule } from '../owners/owners.module.js';
import { PropertiesQueryRepository } from './properties-query.repository.js';
import { PropertiesController } from './properties.controller.js';
import { PropertiesRepository } from './properties.repository.js';
import { PropertiesService } from './properties.service.js';
import { PropertyAccess } from './property-access.service.js';
import { PropertyImageUrls } from './property-image-urls.js';
import { PropertyPhotosController } from './property-photos.controller.js';
import { PropertyPhotosRepository } from './property-photos.repository.js';
import { PropertyPhotosService } from './property-photos.service.js';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule, OwnersModule],
  controllers: [PropertiesController, PropertyPhotosController],
  providers: [
    PropertiesService,
    PropertyPhotosService,
    PropertyAccess,
    PropertyImageUrls,
    PropertiesRepository,
    PropertiesQueryRepository,
    PropertyPhotosRepository,
  ],
  // Viewings holds the listing it books on, in its own transaction.
  exports: [PropertiesService, PropertyImageUrls],
})
export class PropertiesModule {}
