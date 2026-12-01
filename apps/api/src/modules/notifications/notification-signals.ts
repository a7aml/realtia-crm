import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../common/redis/redis.constants.js';
import { AppConfigService } from '../../config/app-config.service.js';

/**
 * "This user has something new" (notifications.md §3), sent after commit
 * from the API or the worker over Redis pub/sub. Every API instance hears
 * it and tells that user's open tabs; the tabs then refetch over HTTP, so
 * nothing private travels this way.
 */
@Injectable()
export class NotificationSignals {
  private readonly logger = new Logger(NotificationSignals.name);

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: AppConfigService,
  ) {}

  /** Pub/sub channels are not key-prefixed, so the environment is added here. */
  get channel(): string {
    return `realtia:${this.config.nodeEnv}:notifications`;
  }

  async changed(userId: string): Promise<void> {
    try {
      await this.redis.publish(this.channel, userId);
    } catch (error) {
      // The 60-second refresh in the app still picks it up (§3).
      this.logger.warn({
        msg: 'Notification signal failed',
        err: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
