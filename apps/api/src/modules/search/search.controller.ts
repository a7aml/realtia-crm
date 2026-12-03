import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import { SearchQueryDto, SearchResultDto } from './dto/search.dto.js';
import { SearchRateLimitGuard } from './search-rate-limit.guard.js';
import { SearchService } from './search.service.js';

/** The top-bar search for staff (docs/business/global-search.md). */
@ApiTags('search')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  // Runs after sign-in, so it counts per user (§4).
  @UseGuards(SearchRateLimitGuard)
  @ApiOkResponse({ type: SearchResultDto })
  @ApiTooManyRequestsResponse({ description: 'Over 60 searches a minute' })
  find(
    @CurrentUser() user: AuthUser,
    @Query() query: SearchQueryDto,
  ): Promise<SearchResultDto> {
    return this.search.find(user, query.q);
  }
}
