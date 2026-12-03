import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { UserRole } from '../../generated/prisma/client.js';
import { AUTH_COOKIES } from '../../common/auth/auth-cookies.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import { readCookie } from '../../common/auth/read-cookie.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { describeUserAgent } from '../../common/http/user-agent.js';
import { AuditService } from '../audit/audit.service.js';
import { accountErrors } from '../account/account.errors.js';
import { AuthCookieWriter } from './auth-cookie.writer.js';
import { authErrors } from './auth.errors.js';
import { SessionsService } from './services/sessions.service.js';

class SessionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Edge on Windows' }) device!: string;
  @ApiProperty({ type: String, nullable: true }) ipAddress!: string | null;
  @ApiProperty() signedInAt!: string;
  @ApiProperty({ description: 'Last time the session was refreshed' })
  lastUsedAt!: string;
  @ApiProperty({ description: 'This browser' }) current!: boolean;
}

class RevokedDto {
  @ApiProperty({ description: 'Sessions signed out' }) revoked!: number;
}

/**
 * The user's own signed-in devices (account.md §4). Under /auth because the
 * session cookie is only sent there: it tells which session is this one.
 */
@ApiTags('auth')
@Roles(UserRole.AGENT, UserRole.ADMIN, UserRole.CLIENT, UserRole.OWNER)
@Controller('auth/sessions')
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
    private readonly cookies: AuthCookieWriter,
  ) {}

  @Get()
  @ApiOkResponse({ type: SessionDto, isArray: true })
  async list(
    @ReqContext() context: RequestContext,
    @Req() request: Request,
  ): Promise<SessionDto[]> {
    const current = await this.current(context, request);
    const rows = await this.sessions.list(context.actorId);
    return rows.map((row) => ({
      id: row.familyId,
      device: describeUserAgent(row.userAgent),
      ipAddress: row.ipAddress,
      signedInAt: row.signedInAt.toISOString(),
      lastUsedAt: row.lastUsedAt.toISOString(),
      current: row.familyId === current,
    }));
  }

  /** Signs out one session; signing out this one also clears its cookies. */
  @Delete(':id')
  @ApiOkResponse({ type: RevokedDto })
  async revoke(
    @Param('id', new ParseUUIDPipe()) id: string,
    @ReqContext() context: RequestContext,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RevokedDto> {
    const current = await this.current(context, request);
    if (!(await this.sessions.revokeOne(context.actorId, id))) {
      throw accountErrors.sessionNotFound();
    }
    await this.record(context, 1);
    if (id === current) this.cookies.clearSession(response);
    return { revoked: 1 };
  }

  @Post('revoke-others')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: RevokedDto })
  async revokeOthers(
    @ReqContext() context: RequestContext,
    @Req() request: Request,
  ): Promise<RevokedDto> {
    const current = await this.current(context, request);
    // Without a known current session every session would end, this one too.
    if (!current) throw authErrors.sessionExpired();
    const revoked = await this.sessions.revokeOthers(context.actorId, current);
    if (revoked > 0) await this.record(context, revoked);
    return { revoked };
  }

  private current(context: RequestContext, request: Request) {
    return this.sessions.familyOf(
      context.actorId,
      readCookie(request, AUTH_COOKIES.refresh.name),
    );
  }

  private record(context: RequestContext, count: number): Promise<void> {
    return this.audit.record(context, {
      action: 'account.sessions_revoked',
      entityType: 'User',
      entityId: context.actorId,
      after: { sessions: count },
    });
  }
}
