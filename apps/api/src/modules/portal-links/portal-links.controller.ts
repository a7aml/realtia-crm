import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  type PortalAccount,
  type PortalLoginState,
  type PortalRecordKind,
  PortalLinksService,
} from './portal-links.service.js';

class PortalAccountDto implements PortalAccount {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() name!: string;
  @ApiProperty() active!: boolean;
}

class PortalLoginDto implements PortalLoginState {
  @ApiProperty({ type: PortalAccountDto, nullable: true })
  linked!: PortalAccountDto | null;
  @ApiProperty({
    type: PortalAccountDto,
    nullable: true,
    description: 'A same-email account that can be linked',
  })
  candidate!: PortalAccountDto | null;
  @ApiProperty() canLink!: boolean;
  @ApiProperty() canUnlink!: boolean;
}

const RecordId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/** One controller per record type, sharing the service (messages.md §2). */
function portalLoginController(kind: PortalRecordKind, path: string) {
  @ApiTags(`${path}: portal login`)
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @Controller(`${path}/:id/portal-login`)
  class PortalLoginController {
    constructor(readonly links: PortalLinksService) {}

    @Get()
    @ApiOkResponse({ type: PortalLoginDto })
    state(
      @CurrentUser() user: AuthUser,
      @RecordId() id: string,
    ): Promise<PortalLoginState> {
      return this.links.state(user, kind, id);
    }

    /** The record's agent links the same-email account. */
    @Post()
    @Roles(UserRole.AGENT)
    @HttpCode(HttpStatus.OK)
    @ApiOkResponse({ type: PortalLoginDto })
    link(
      @CurrentUser() user: AuthUser,
      @RecordId() id: string,
      @ReqContext() context: RequestContext,
    ): Promise<PortalLoginState> {
      return this.links.link(user, kind, id, context);
    }

    @Delete()
    @Roles(UserRole.ADMIN)
    @ApiOkResponse({ type: PortalLoginDto })
    unlink(
      @CurrentUser() user: AuthUser,
      @RecordId() id: string,
      @ReqContext() context: RequestContext,
    ): Promise<PortalLoginState> {
      return this.links.unlink(user, kind, id, context);
    }
  }
  return PortalLoginController;
}

export const ClientPortalLoginController = portalLoginController(
  'client',
  'clients',
);
export const OwnerPortalLoginController = portalLoginController(
  'owner',
  'owners',
);
