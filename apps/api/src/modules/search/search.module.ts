import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { SearchController } from './search.controller.js';
import { SearchRateLimitGuard } from './search-rate-limit.guard.js';
import { SearchRepository } from './search.repository.js';
import { SearchService } from './search.service.js';

@Module({
  imports: [PrismaModule, AccessModule],
  controllers: [SearchController],
  providers: [SearchService, SearchRepository, SearchRateLimitGuard],
})
export class SearchModule {}
