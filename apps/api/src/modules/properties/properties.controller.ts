import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { ListPropertiesQueryDto } from './dto/list-properties-query.dto.js';
import { ChangePropertyStatusDto } from './dto/property-action.dto.js';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
} from './dto/property-input.dto.js';
import {
  DistrictListDto,
  PropertyDetailDto,
  PropertyListResponseDto,
} from './dto/property-responses.dto.js';
import { PropertiesService } from './properties.service.js';

export const PropertyId = () =>
  Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Listings (docs/business/properties.md). Reads: agents (own and shared
 * listings) and admins (all). Writes: agents only; admins get 403.
 */
@ApiTags('properties')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('properties')
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  @ApiOkResponse({ type: PropertyListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListPropertiesQueryDto,
  ): Promise<PropertyListResponseDto> {
    return this.properties.list(user, query);
  }

  /** Districts for the filter menu. Declared before :id on purpose. */
  @Get('districts')
  @ApiOkResponse({ type: DistrictListDto })
  async districts(@CurrentUser() user: AuthUser): Promise<DistrictListDto> {
    return { districts: await this.properties.districts(user) };
  }

  @Get(':id')
  @ApiOkResponse({ type: PropertyDetailDto })
  get(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
  ): Promise<PropertyDetailDto> {
    return this.properties.get(user, id);
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: PropertyDetailDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreatePropertyDto,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.properties.create(user, body, context);
  }

  @Patch(':id')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: PropertyDetailDto })
  update(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @Body() body: UpdatePropertyDto,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.properties.update(user, id, body, context);
  }

  @Post(':id/status')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PropertyDetailDto })
  changeStatus(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @Body() body: ChangePropertyStatusDto,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.properties.changeStatus(user, id, body.status, context);
  }

  @Delete(':id')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  delete(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.properties.delete(user, id, context);
  }
}
