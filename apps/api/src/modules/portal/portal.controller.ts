import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import {
  CurrentUser,
  Public,
  Roles,
} from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { ClientPreferencesDto } from '../clients/dto/client-preferences.dto.js';
import {
  CancelViewingDto,
  ClientViewingDto,
  ListingDetailDto,
  ListingPageDto,
  ListListingsQueryDto,
  PortalHomeDto,
  PortalMeDto,
  PortalPreferencesDto,
  RequestViewingDto,
  SavedListingDto,
  SavedOfClientDto,
} from './dto/portal.dto.js';
import { PortalService } from './portal.service.js';

const Id = (name: string) => Param(name, new ParseUUIDPipe({ version: '7' }));

/** Public listings: no sign-in (client-portal.md §2). */
@ApiTags('public: listings')
@Public()
@Controller('public/listings')
export class PublicListingsController {
  constructor(private readonly portal: PortalService) {}

  @Get()
  @ApiOkResponse({ type: ListingPageDto })
  list(@Query() query: ListListingsQueryDto): Promise<ListingPageDto> {
    return this.portal.listings(query);
  }

  @Get('districts')
  @ApiOkResponse({ type: String, isArray: true })
  districts(): Promise<string[]> {
    return this.portal.districts();
  }

  @Get(':id')
  @ApiOkResponse({ type: ListingDetailDto })
  detail(@Id('id') id: string): Promise<ListingDetailDto> {
    return this.portal.listing(id);
  }
}

/** The signed-in client's own pages (client-portal.md §2–3). */
@ApiTags('portal')
@Roles(UserRole.CLIENT)
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get('me')
  @ApiOkResponse({ type: PortalMeDto })
  me(@CurrentUser() user: AuthUser): Promise<PortalMeDto> {
    return this.portal.me(user);
  }

  @Get('home')
  @ApiOkResponse({ type: PortalHomeDto })
  home(@CurrentUser() user: AuthUser): Promise<PortalHomeDto> {
    return this.portal.home(user);
  }

  @Get('saved')
  @ApiOkResponse({ type: SavedListingDto, isArray: true })
  saved(@CurrentUser() user: AuthUser): Promise<SavedListingDto[]> {
    return this.portal.saved(user);
  }

  @Get('saved/ids')
  @ApiOkResponse({ type: String, isArray: true })
  savedIds(@CurrentUser() user: AuthUser): Promise<string[]> {
    return this.portal.savedIds(user);
  }

  @Put('saved/:propertyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  save(
    @CurrentUser() user: AuthUser,
    @Id('propertyId') propertyId: string,
  ): Promise<void> {
    return this.portal.save(user, propertyId);
  }

  @Delete('saved/:propertyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  unsave(
    @CurrentUser() user: AuthUser,
    @Id('propertyId') propertyId: string,
  ): Promise<void> {
    return this.portal.unsave(user, propertyId);
  }

  @Get('preferences')
  @ApiOkResponse({ type: PortalPreferencesDto })
  preferences(@CurrentUser() user: AuthUser) {
    return this.portal.preferences(user);
  }

  @Put('preferences')
  @ApiOkResponse({ type: PortalPreferencesDto })
  savePreferences(
    @CurrentUser() user: AuthUser,
    @Body() body: ClientPreferencesDto,
    @ReqContext() context: RequestContext,
  ) {
    return this.portal.savePreferences(user, body, context);
  }

  @Get('viewings')
  @ApiOkResponse({ type: ClientViewingDto, isArray: true })
  viewings(@CurrentUser() user: AuthUser): Promise<ClientViewingDto[]> {
    return this.portal.viewingsOf(user);
  }

  @Post('viewings')
  @ApiCreatedResponse({ type: ClientViewingDto })
  requestViewing(
    @CurrentUser() user: AuthUser,
    @Body() body: RequestViewingDto,
    @ReqContext() context: RequestContext,
  ): Promise<ClientViewingDto> {
    return this.portal.requestViewing(user, body, context);
  }

  @Post('viewings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ClientViewingDto })
  cancelViewing(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
    @Body() body: CancelViewingDto,
    @ReqContext() context: RequestContext,
  ): Promise<ClientViewingDto> {
    return this.portal.cancelViewing(user, id, body.reason, context);
  }
}

/** The agent's view of what a client saved (client-portal.md decisions). */
@ApiTags('clients')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('clients/:id/saved-listings')
export class ClientSavedListingsController {
  constructor(private readonly portal: PortalService) {}

  @Get()
  @ApiOkResponse({ type: SavedOfClientDto, isArray: true })
  list(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
  ): Promise<SavedOfClientDto[]> {
    return this.portal.savedOfClient(user, id);
  }
}
