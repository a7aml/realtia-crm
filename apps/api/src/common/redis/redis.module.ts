import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfigService } from '../../config/app-config.service.js';
import { REDIS_CLIENT } from './redis.constants.js';

// Fail a command quickly instead of queueing it while Redis is down.
const MAX_RETRIES_PER_REQUEST = 2;

/**
 * One shared Redis connection. Every key is namespaced as
 * `realtia:<env>:` (scalability rules §5), so environments sharing one
 * Redis never collide.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        new Redis(config.redisUrl, {
          keyPrefix: `realtia:${config.nodeEnv}:`,
          lazyConnect: true,
          maxRetriesPerRequest: MAX_RETRIES_PER_REQUEST,
        }),
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status === 'ready') {
      await this.redis.quit();
      return;
    }
    this.redis.disconnect();
  }
}
