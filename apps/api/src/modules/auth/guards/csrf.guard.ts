import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  AUTH_COOKIES,
  CSRF_HEADER,
} from '../../../common/auth/auth-cookies.js';
import { readCookie } from '../../../common/auth/read-cookie.js';
import { safeEqual } from '../../../common/security/secure-token.js';
import { authErrors } from '../auth.errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF check (security rules §6) on every request that can
 * change state, signed in or not: the X-CSRF-Token header must equal the
 * CSRF cookie. Another site can send the cookie but cannot read it to set
 * the header.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) {
      return true;
    }
    const cookieToken = readCookie(request, AUTH_COOKIES.csrf.name);
    const headerToken = request.get(CSRF_HEADER);
    if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
      throw authErrors.csrfInvalid();
    }
    return true;
  }
}
