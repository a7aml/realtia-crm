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
  // The AI assistant finds records with it (ai-assistant.md §2).
  exports: [SearchService],
})
export class SearchModule {}
