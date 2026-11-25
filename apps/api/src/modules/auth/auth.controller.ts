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
import { CurrentUser, Public } from '../../common/auth/auth.decorators.js';
import { readCookie } from '../../common/auth/read-cookie.js';
import { AuthRateLimit } from '../../common/rate-limit/auth-rate-limit.decorator.js';
import { AuthCookieWriter } from './auth-cookie.writer.js';
import { authErrors } from './auth.errors.js';
import {
  ResendVerificationDto,
  VerifyEmailDto,
} from './dto/email-verification.dto.js';
import { SignInDto } from './dto/sign-in.dto.js';
import { SignUpDto } from './dto/sign-up.dto.js';
import {
  type AuthSession,
  AuthService,
  type SignInScope,
} from './services/auth.service.js';
import { EmailVerificationService } from './services/email-verification.service.js';
import type { SessionMeta } from './services/sessions.service.js';

const MAX_USER_AGENT_LENGTH = 500;

// Identical whether or not the email already has an account.
const SIGN_UP_MESSAGE =
  'Check your email for a link to confirm your address and finish creating your account.';
const RESEND_MESSAGE =
  'If this email needs confirming, we sent a new link. Check your inbox.';

interface UserResponse {
  user: AuthUser;
}

interface MessageResponse {
  message: string;
}

function sessionMeta(request: Request): SessionMeta {
  return {
    userAgent:
      request.get('user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
    ipAddress: request.ip ?? null,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly emailVerification: EmailVerificationService,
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

  @Public()
  @AuthRateLimit()
  @Post('sign-up')
  @HttpCode(HttpStatus.ACCEPTED)
  async signUp(@Body() body: SignUpDto): Promise<MessageResponse> {
    await this.auth.signUp(body);
    return { message: SIGN_UP_MESSAGE };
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

  @Get('me')
  me(@CurrentUser() user: AuthUser): UserResponse {
    return { user };
  }

  @Public()
  @AuthRateLimit()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() body: VerifyEmailDto): Promise<MessageResponse> {
    await this.emailVerification.verify(body.token);
    return { message: 'Your email is confirmed. You can sign in now.' };
  }

  @Public()
  @AuthRateLimit()
  @Post('verify-email/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(
    @Body() body: ResendVerificationDto,
  ): Promise<MessageResponse> {
    await this.emailVerification.resend(body.email);
    return { message: RESEND_MESSAGE };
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
