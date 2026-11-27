import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  CreateDealDto,
  LoseDealDto,
  MoveDealDto,
  ReopenDealDto,
  UpdateDealDto,
} from './dto/deal-input.dto.js';
import {
  BoardQueryDto,
  ListDealsQueryDto,
} from './dto/list-deals-query.dto.js';
import {
  DealBoardDto,
  DealDetailDto,
  DealListResponseDto,
} from './dto/deal-responses.dto.js';
import { DealsService } from './deals.service.js';

const DealId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Deals (docs/business/deals.md). Reads: the deal agent, the listing agent
 * (read only, no client contact) and admins. Writes: the deal agent only;
 * an admin gets 403 from the role guard, a listing agent from the policy.
 */
@ApiTags('deals')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('deals')
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  @ApiOkResponse({ type: DealListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListDealsQueryDto,
  ): Promise<DealListResponseDto> {
    return this.deals.list(user, query);
  }

  @Get('board')
  @ApiOkResponse({ type: DealBoardDto })
  board(
    @CurrentUser() user: AuthUser,
    @Query() query: BoardQueryDto,
  ): Promise<DealBoardDto> {
    return this.deals.board(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: DealDetailDto })
  get(
    @CurrentUser() user: AuthUser,
    @DealId() id: string,
  ): Promise<DealDetailDto> {
    return this.deals.get(user, id);
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: DealDetailDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateDealDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.deals.create(user, body, context);
  }

  @Patch(':id')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: DealDetailDto })
  update(
    @CurrentUser() user: AuthUser,
    @DealId() id: string,
    @Body() body: UpdateDealDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.deals.update(user, id, body, context);
  }

  @Post(':id/stage')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  move(
    @CurrentUser() user: AuthUser,
    @DealId() id: string,
    @Body() body: MoveDealDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.deals.move(user, id, body, context);
  }

  @Post(':id/lose')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  lose(
    @CurrentUser() user: AuthUser,
    @DealId() id: string,
    @Body() body: LoseDealDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.deals.lose(user, id, body, context);
  }

  @Post(':id/reopen')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  reopen(
    @CurrentUser() user: AuthUser,
    @DealId() id: string,
    @Body() body: ReopenDealDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.deals.reopen(user, id, body, context);
  }
}
