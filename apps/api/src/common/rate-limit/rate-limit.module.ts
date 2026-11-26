import { type ExecutionContext, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { AppConfigService } from '../../config/app-config.service.js';
import { REDIS_CLIENT } from '../redis/redis.constants.js';
import { AUTH_RATE_LIMIT_KEY } from './auth-rate-limit.decorator.js';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';
import { UPLOAD_RATE_LIMIT_KEY } from './upload-rate-limit.decorator.js';

const ONE_MINUTE_MS = 60_000;

/** True when the handler or its controller carries the marker. */
function isMarked(context: ExecutionContext, key: string): boolean {
  const targets = [context.getHandler(), context.getClass()];
  return targets.some((target) => Reflect.getMetadata(key, target) === true);
}

/**
 * Throttlers counted per client IP in Redis (shared across instances):
 * `default` on every route, `auth` only on @AuthRateLimit() routes and
 * `upload` only on @UploadRateLimit() routes.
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
            skipIf: (context) => !isMarked(context, AUTH_RATE_LIMIT_KEY),
          },
          {
            name: 'upload',
            ttl: ONE_MINUTE_MS,
            limit: config.rateLimit.uploadPerMinute,
            skipIf: (context) => !isMarked(context, UPLOAD_RATE_LIMIT_KEY),
          },
        ],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
  ],
})
export class RateLimitModule {}
