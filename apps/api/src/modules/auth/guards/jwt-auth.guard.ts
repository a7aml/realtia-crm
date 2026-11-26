import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AUTH_COOKIES } from '../../../common/auth/auth-cookies.js';
import {
  ALLOWED_DURING_PASSWORD_CHANGE_KEY,
  IS_PUBLIC_KEY,
} from '../../../common/auth/auth.decorators.js';
import { readCookie } from '../../../common/auth/read-cookie.js';
import { UsersService } from '../../users/users.service.js';
import { authErrors } from '../auth.errors.js';
import { AccessTokenService } from '../services/access-token.service.js';

/**
 * Global guard: every route requires a valid access token unless it is
 * marked @Public(). The user is reloaded on each request, so a suspended or
 * deleted account loses access at once, not when its token expires. A user
 * who must change their password only reaches routes marked
 * @AllowedDuringPasswordChange().
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const token = readCookie(request, AUTH_COOKIES.access.name);
    const payload = token ? await this.accessTokens.verify(token) : null;
    const user = payload ? await this.users.findActiveById(payload.sub) : null;
    if (!user) {
      throw authErrors.unauthorized();
    }
    if (
      user.mustChangePassword &&
      !this.isAllowedDuringPasswordChange(context)
    ) {
      throw authErrors.passwordChangeRequired();
    }
    request.user = user;
    return true;
  }

  private isAllowedDuringPasswordChange(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(
        ALLOWED_DURING_PASSWORD_CHANGE_KEY,
        [context.getHandler(), context.getClass()],
      ) === true
    );
  }
}
