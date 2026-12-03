import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Redis } from 'ioredis';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CommonErrorCode } from '../../common/exceptions/error-codes.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { REDIS_CLIENT } from '../../common/redis/redis.constants.js';

/** global-search.md §4: searches per user per minute. */
export const SEARCHES_PER_MINUTE = 60;
const WINDOW_SECONDS = 60;

/**
 * Counts searches per signed-in user (the global throttler runs before
 * sign-in, so it can only count per IP). A fixed one-minute window in
 * Redis, shared by every API instance.
 */
@Injectable()
export class SearchRateLimitGuard implements CanActivate {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const user = http.getRequest<Request & { user?: AuthUser }>().user;
    if (!user) return true;
    const window = Math.floor(Date.now() / (WINDOW_SECONDS * 1000));
    const key = `rate:search:${user.id}:${window}`;
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, WINDOW_SECONDS + 5);
    if (count <= SEARCHES_PER_MINUTE) return true;
    const retryAfter =
      WINDOW_SECONDS - (Math.floor(Date.now() / 1000) % WINDOW_SECONDS);
    http.getResponse<Response>().setHeader('Retry-After', String(retryAfter));
    throw new AppException({
      code: CommonErrorCode.TOO_MANY_REQUESTS,
      status: HttpStatus.TOO_MANY_REQUESTS,
      message: 'Too many searches. Wait a moment and try again.',
    });
  }
}
