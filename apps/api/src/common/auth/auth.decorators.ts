import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from './auth-user.js';

export const IS_PUBLIC_KEY = 'auth:public';
export const ROLES_KEY = 'auth:roles';
export const ALLOWED_DURING_PASSWORD_CHANGE_KEY =
  'auth:allowed-during-password-change';

/** Opens a route to unauthenticated callers. Every other route needs sign-in. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Lets a signed-in user who must change their password still call this
 * route (only "me", "change password" and "sign out" use it).
 */
export const AllowedDuringPasswordChange = () =>
  SetMetadata(ALLOWED_DURING_PASSWORD_CHANGE_KEY, true);

/** Restricts a route to the given roles (checked by RolesGuard). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** The signed-in user. Only valid on routes that are not @Public(). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | undefined =>
    context.switchToHttp().getRequest<Request>().user,
);
