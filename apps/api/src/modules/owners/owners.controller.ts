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
import { CreateOwnerDto, UpdateOwnerDto } from './dto/owner-input.dto.js';
import { ListOwnersQueryDto } from './dto/list-owners-query.dto.js';
import {
  OwnerDetailDto,
  OwnerListResponseDto,
} from './dto/owner-responses.dto.js';
import { OwnersService } from './owners.service.js';

const OwnerId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Owners (docs/business/owners.md). Reads: agents (own) and admins (all).
 * Writes: agents only; an admin gets 403 from the role guard.
 */
@ApiTags('owners')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('owners')
export class OwnersController {
  constructor(private readonly owners: OwnersService) {}

  @Get()
  @ApiOkResponse({ type: OwnerListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListOwnersQueryDto,
  ): Promise<OwnerListResponseDto> {
    return this.owners.list(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: OwnerDetailDto })
  get(
    @CurrentUser() user: AuthUser,
    @OwnerId() id: string,
  ): Promise<OwnerDetailDto> {
    return this.owners.get(user, id);
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: OwnerDetailDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateOwnerDto,
    @ReqContext() context: RequestContext,
  ): Promise<OwnerDetailDto> {
    return this.owners.create(user, body, context);
  }

  @Patch(':id')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: OwnerDetailDto })
  update(
    @CurrentUser() user: AuthUser,
    @OwnerId() id: string,
    @Body() body: UpdateOwnerDto,
    @ReqContext() context: RequestContext,
  ): Promise<OwnerDetailDto> {
    return this.owners.update(user, id, body, context);
  }

  @Delete(':id')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  delete(
    @CurrentUser() user: AuthUser,
    @OwnerId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.owners.delete(user, id, context);
  }
}
