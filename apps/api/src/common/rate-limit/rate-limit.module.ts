import { type ExecutionContext, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { AppConfigService } from '../../config/app-config.service.js';
import { REDIS_CLIENT } from '../redis/redis.constants.js';
import { AUTH_RATE_LIMIT_KEY } from './auth-rate-limit.decorator.js';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';

const ONE_MINUTE_MS = 60_000;

/** True when the handler or its controller is marked with @AuthRateLimit(). */
function isAuthRoute(context: ExecutionContext): boolean {
  const targets = [context.getHandler(), context.getClass()];
  return targets.some(
    (target) => Reflect.getMetadata(AUTH_RATE_LIMIT_KEY, target) === true,
  );
}

/**
 * Two throttlers, both counted per client IP in Redis (shared across
 * instances): `default` on every route, `auth` only on @AuthRateLimit() routes.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService, REDIS_CLIENT],
      useFactory: (config: AppConfigService, redis: Redis) => ({
        throttlers: [
          {
            name: 'default',
            ttl: ONE_MINUTE_MS,
            limit: config.rateLimit.perMinute,
          },
          {
            name: 'auth',
            ttl: ONE_MINUTE_MS,
            limit: config.rateLimit.authPerMinute,
            skipIf: (context) => !isAuthRoute(context),
          },
        ],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
  ],
})
export class RateLimitModule {}
