import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  DealDetailDto,
  DealOfferDto,
} from '../deals/dto/deal-responses.dto.js';
import { DealsService } from '../deals/deals.service.js';
import { CounterOfferDto, CreateOfferDto } from './dto/offer-input.dto.js';
import { OffersService } from './offers.service.js';

const Uuid = (name: string) => Param(name, new ParseUUIDPipe({ version: '7' }));

class OfferListDto {
  @ApiProperty({ type: [DealOfferDto] }) items!: DealOfferDto[];
}

/**
 * Offers of a deal (docs/business/offers.md). Read with the deal (deal
 * agent, listing agent, admin); recorded and answered by the deal agent
 * only. Writes answer with the updated deal.
 */
@ApiTags('offers')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('deals/:dealId/offers')
export class OffersController {
  constructor(
    private readonly offers: OffersService,
    private readonly deals: DealsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: OfferListDto })
  async list(
    @CurrentUser() user: AuthUser,
    @Uuid('dealId') dealId: string,
  ): Promise<OfferListDto> {
    const deal = await this.deals.get(user, dealId);
    return { items: deal.offers };
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: DealDetailDto })
  create(
    @CurrentUser() user: AuthUser,
    @Uuid('dealId') dealId: string,
    @Body() body: CreateOfferDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.offers.create(user, dealId, body, context);
  }

  @Post(':offerId/counter')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  counter(
    @CurrentUser() user: AuthUser,
    @Uuid('dealId') dealId: string,
    @Uuid('offerId') offerId: string,
    @Body() body: CounterOfferDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.offers.counter(user, dealId, offerId, body, context);
  }

  @Post(':offerId/accept')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  accept(
    @CurrentUser() user: AuthUser,
    @Uuid('dealId') dealId: string,
    @Uuid('offerId') offerId: string,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.offers.accept(user, dealId, offerId, context);
  }

  @Post(':offerId/reject')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  reject(
    @CurrentUser() user: AuthUser,
    @Uuid('dealId') dealId: string,
    @Uuid('offerId') offerId: string,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.offers.reject(user, dealId, offerId, context);
  }

  @Post(':offerId/withdraw')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  withdraw(
    @CurrentUser() user: AuthUser,
    @Uuid('dealId') dealId: string,
    @Uuid('offerId') offerId: string,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.offers.withdraw(user, dealId, offerId, context);
  }
}
