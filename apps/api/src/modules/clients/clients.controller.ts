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
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  ChangeClientStatusDto,
  CreateClientDto,
  UpdateClientDto,
} from './dto/client-input.dto.js';
import { ClientPreferencesDto } from './dto/client-preferences.dto.js';
import {
  ClientDetailDto,
  ClientListResponseDto,
} from './dto/client-responses.dto.js';
import { ListClientsQueryDto } from './dto/list-clients-query.dto.js';
import { ClientsService } from './clients.service.js';

const ClientId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Clients (docs/business/clients.md). Reads: agents (own) and admins (all).
 * Writes: agents only; an admin gets 403 from the role guard.
 */
@ApiTags('clients')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @ApiOkResponse({ type: ClientListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListClientsQueryDto,
  ): Promise<ClientListResponseDto> {
    return this.clients.list(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: ClientDetailDto })
  get(
    @CurrentUser() user: AuthUser,
    @ClientId() id: string,
  ): Promise<ClientDetailDto> {
    return this.clients.get(user, id);
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: ClientDetailDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateClientDto,
    @ReqContext() context: RequestContext,
  ): Promise<ClientDetailDto> {
    return this.clients.create(user, body, context);
  }

  @Patch(':id')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: ClientDetailDto })
  update(
    @CurrentUser() user: AuthUser,
    @ClientId() id: string,
    @Body() body: UpdateClientDto,
    @ReqContext() context: RequestContext,
  ): Promise<ClientDetailDto> {
    return this.clients.update(user, id, body, context);
  }

  @Post(':id/status')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ClientDetailDto })
  changeStatus(
    @CurrentUser() user: AuthUser,
    @ClientId() id: string,
    @Body() body: ChangeClientStatusDto,
    @ReqContext() context: RequestContext,
  ): Promise<ClientDetailDto> {
    return this.clients.changeStatus(user, id, body, context);
  }

  @Put(':id/preferences')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: ClientDetailDto })
  savePreferences(
    @CurrentUser() user: AuthUser,
    @ClientId() id: string,
    @Body() body: ClientPreferencesDto,
    @ReqContext() context: RequestContext,
  ): Promise<ClientDetailDto> {
    return this.clients.savePreferences(user, id, body, context);
  }

  @Delete(':id')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  delete(
    @CurrentUser() user: AuthUser,
    @ClientId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.clients.delete(user, id, context);
  }
}
