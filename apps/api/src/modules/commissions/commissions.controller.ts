import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  AdjustCommissionDto,
  CancelCommissionDto,
  CommissionIdsDto,
  PayCommissionsDto,
} from './dto/commission-input.dto.js';
import {
  CommissionBatchDto,
  CommissionDetailDto,
  CommissionListResponseDto,
  CommissionTotalsDto,
} from './dto/commission-responses.dto.js';
import {
  CommissionFiltersDto,
  ListCommissionsQueryDto,
} from './dto/list-commissions-query.dto.js';
import { CommissionsService } from './commissions.service.js';

const CommissionId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Commissions (docs/business/commissions.md). Reads: admins (all) and
 * agents (their own; another agent's answers 404). Writes: admins only
 * (agency money); an agent gets 403 from the role guard.
 */
@ApiTags('commissions')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('commissions')
export class CommissionsController {
  constructor(private readonly commissions: CommissionsService) {}

  @Get()
  @ApiOkResponse({ type: CommissionListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListCommissionsQueryDto,
  ): Promise<CommissionListResponseDto> {
    return this.commissions.list(user, query);
  }

  @Get('totals')
  @ApiOkResponse({ type: CommissionTotalsDto })
  totals(
    @CurrentUser() user: AuthUser,
    @Query() query: CommissionFiltersDto,
  ): Promise<CommissionTotalsDto> {
    return this.commissions.totals(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: CommissionDetailDto })
  get(
    @CurrentUser() user: AuthUser,
    @CommissionId() id: string,
  ): Promise<CommissionDetailDto> {
    return this.commissions.get(user, id);
  }

  @Post('approve')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: CommissionBatchDto })
  approve(
    @Body() body: CommissionIdsDto,
    @ReqContext() context: RequestContext,
  ): Promise<CommissionBatchDto> {
    return this.commissions.approve(body, context);
  }

  @Post('pay')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: CommissionBatchDto })
  pay(
    @Body() body: PayCommissionsDto,
    @ReqContext() context: RequestContext,
  ): Promise<CommissionBatchDto> {
    return this.commissions.pay(body, context);
  }

  @Post(':id/adjust')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: CommissionDetailDto })
  adjust(
    @CommissionId() id: string,
    @Body() body: AdjustCommissionDto,
    @ReqContext() context: RequestContext,
  ): Promise<CommissionDetailDto> {
    return this.commissions.adjust(id, body, context);
  }

  @Post(':id/cancel')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: CommissionDetailDto })
  cancel(
    @CommissionId() id: string,
    @Body() body: CancelCommissionDto,
    @ReqContext() context: RequestContext,
  ): Promise<CommissionDetailDto> {
    return this.commissions.cancel(id, body, context);
  }
}
