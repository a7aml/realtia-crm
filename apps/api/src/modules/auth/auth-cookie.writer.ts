import { Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AUTH_COOKIES } from '../../common/auth/auth-cookies.js';
import { readCookie } from '../../common/auth/read-cookie.js';
import { generateToken } from '../../common/security/secure-token.js';
import { AppConfigService } from '../../config/app-config.service.js';
import type { AuthSession } from './services/auth.service.js';

const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

type SessionCookies = Pick<
  AuthSession,
  'accessToken' | 'refreshToken' | 'refreshExpiresAt'
>;

/** Writes the auth cookies: httpOnly, SameSite=Strict, Secure outside local http. */
@Injectable()
export class AuthCookieWriter {
  constructor(private readonly config: AppConfigService) {}

  setSession(response: Response, session: SessionCookies): void {
    const { access, refresh } = AUTH_COOKIES;
    response.cookie(access.name, session.accessToken, {
      ...this.baseOptions(),
      path: access.path,
      maxAge: this.config.auth.accessTokenTtlSeconds * 1000,
    });
    response.cookie(refresh.name, session.refreshToken, {
      ...this.baseOptions(),
      path: refresh.path,
      expires: session.refreshExpiresAt,
    });
  }

  clearSession(response: Response): void {
    const { access, refresh } = AUTH_COOKIES;
    response.clearCookie(access.name, {
      ...this.baseOptions(),
      path: access.path,
    });
    response.clearCookie(refresh.name, {
      ...this.baseOptions(),
      path: refresh.path,
    });
  }

  /**
   * Returns the CSRF token, reusing the existing cookie so several open tabs
   * keep one shared token instead of overwriting each other's.
   */
  ensureCsrfToken(request: Request, response: Response): string {
    const existing = readCookie(request, AUTH_COOKIES.csrf.name);
    const token =
      existing && TOKEN_FORMAT.test(existing) ? existing : generateToken();
    response.cookie(AUTH_COOKIES.csrf.name, token, {
      ...this.baseOptions(),
      httpOnly: false, // the web app must read it to send it back as a header
      path: AUTH_COOKIES.csrf.path,
    });
    return token;
  }

  private baseOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.auth.cookieSecure,
      sameSite: 'strict',
    };
  }
}
