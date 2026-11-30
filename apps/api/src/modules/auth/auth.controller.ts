import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AUTH_COOKIES } from '../../common/auth/auth-cookies.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import {
  AllowedDuringPasswordChange,
  CurrentUser,
  Public,
} from '../../common/auth/auth.decorators.js';
import { readCookie } from '../../common/auth/read-cookie.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AuthRateLimit } from '../../common/rate-limit/auth-rate-limit.decorator.js';
import { AuthCookieWriter } from './auth-cookie.writer.js';
import { authErrors } from './auth.errors.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { SignInDto } from './dto/sign-in.dto.js';
import { SignUpDto } from './dto/sign-up.dto.js';
import {
  type AuthSession,
  AuthService,
  type SignInScope,
} from './services/auth.service.js';
import type { SessionMeta } from './services/sessions.service.js';

const MAX_USER_AGENT_LENGTH = 500;
const MAX_IP_LENGTH = 45;
const MAX_REQUEST_ID_LENGTH = 64;

interface UserResponse {
  user: AuthUser;
}

function sessionMeta(request: Request): SessionMeta {
  return {
    userAgent:
      request.get('user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
    ipAddress: request.ip?.slice(0, MAX_IP_LENGTH) ?? null,
    requestId:
      typeof request.id === 'string'
        ? request.id.slice(0, MAX_REQUEST_ID_LENGTH)
        : null,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookieWriter,
  ) {}

  @Public()
  @Get('csrf')
  csrf(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): { csrfToken: string } {
    return { csrfToken: this.cookies.ensureCsrfToken(request, response) };
  }

  /** Creates the account and signs it in at once (no email verification). */
  @Public()
  @AuthRateLimit()
  @Post('sign-up')
  @HttpCode(HttpStatus.CREATED)
  async signUp(
    @Body() body: SignUpDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    const session = await this.auth.signUp(body, sessionMeta(request));
    return this.respondWithSession(response, session);
  }

  @Public()
  @AuthRateLimit()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  signIn(
    @Body() body: SignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    return this.signInWithScope('portal', { body, request, response });
  }

  /** Used only by the unlinked admin page. Accepts admin accounts only. */
  @Public()
  @AuthRateLimit()
  @Post('admin/sign-in')
  @HttpCode(HttpStatus.OK)
  adminSignIn(
    @Body() body: SignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    return this.signInWithScope('admin', { body, request, response });
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    const refreshToken = readCookie(request, AUTH_COOKIES.refresh.name);
    if (!refreshToken) {
      throw authErrors.sessionExpired();
    }
    try {
      const session = await this.auth.refresh(
        refreshToken,
        sessionMeta(request),
      );
      return this.respondWithSession(response, session);
    } catch (error) {
      // A failed refresh ends the session in the browser too.
      this.cookies.clearSession(response);
      throw error;
    }
  }

  @Public()
  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = readCookie(request, AUTH_COOKIES.refresh.name);
    if (refreshToken) {
      await this.auth.signOut(refreshToken);
    }
    this.cookies.clearSession(response);
  }

  @AllowedDuringPasswordChange()
  @Get('me')
  me(@CurrentUser() user: AuthUser): UserResponse {
    return { user };
  }

  /** Sets a new password; required first after an admin creates or resets it. */
  @AllowedDuringPasswordChange()
  @AuthRateLimit()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() body: ChangePasswordDto,
    @Req() request: Request,
    @ReqContext() context: RequestContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    const session = await this.auth.changePassword(
      user.id,
      body,
      sessionMeta(request),
      context,
    );
    return this.respondWithSession(response, session);
  }

  private async signInWithScope(
    scope: SignInScope,
    http: { body: SignInDto; request: Request; response: Response },
  ): Promise<UserResponse> {
    const session = await this.auth.signIn(
      http.body,
      scope,
      sessionMeta(http.request),
    );
    return this.respondWithSession(http.response, session);
  }

  private respondWithSession(
    response: Response,
    session: AuthSession,
  ): UserResponse {
    this.cookies.setSession(response, session);
    return { user: session.user };
  }
}
