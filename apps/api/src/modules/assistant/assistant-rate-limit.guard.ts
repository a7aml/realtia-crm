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
import { AppException } from '../../common/exceptions/app.exception.js';
import { CommonErrorCode } from '../../common/exceptions/error-codes.js';
import { REDIS_CLIENT } from '../../common/redis/redis.constants.js';
import { MESSAGES_PER_DAY, MESSAGES_PER_MINUTE } from './assistant.types.js';

const MINUTE = 60;
const DAY = 86_400;

/**
 * ai-assistant.md §8: messages per agent per minute and per day, in fixed
 * windows in Redis shared by every API instance. Over either limit the
 * agent is told when to try again; the rest of the CRM is not affected.
 */
@Injectable()
export class AssistantRateLimitGuard implements CanActivate {
  /** The counters' name; voice clips are counted on their own. */
  protected readonly scope: string = 'assistant';

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const user = http.getRequest<Request & { user?: AuthUser }>().user;
    if (!user) return true;
    for (const [seconds, limit] of [
      [MINUTE, MESSAGES_PER_MINUTE],
      [DAY, MESSAGES_PER_DAY],
    ] as const) {
      const retryAfter = await this.overLimit(user.id, seconds, limit);
      if (retryAfter !== null) {
        http
          .getResponse<Response>()
          .setHeader('Retry-After', String(retryAfter));
        throw new AppException({
          code: CommonErrorCode.TOO_MANY_REQUESTS,
          status: HttpStatus.TOO_MANY_REQUESTS,
          message:
            seconds === MINUTE
              ? 'Too many messages. Wait a moment and try again.'
              : 'You have reached today’s assistant limit. Try again tomorrow.',
        });
      }
    }
    return true;
  }

  /** Seconds until the window ends when over the limit, else null. */
  private async overLimit(
    userId: string,
    seconds: number,
    limit: number,
  ): Promise<number | null> {
    const now = Math.floor(Date.now() / 1000);
    const key = `rate:${this.scope}:${seconds}:${userId}:${Math.floor(now / seconds)}`;
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, seconds + 5);
    return count <= limit ? null : seconds - (now % seconds);
  }
}

/** The same limits for voice clips, counted apart from messages. */
@Injectable()
export class AssistantVoiceRateLimitGuard extends AssistantRateLimitGuard {
  protected override readonly scope = 'assistant-voice';
}
