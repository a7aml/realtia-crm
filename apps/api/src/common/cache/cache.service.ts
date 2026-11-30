import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants.js';

/**
 * Cache-aside over Redis (scalability rules §5). Business code uses this,
 * never the Redis client. If Redis fails, the value is loaded from the
 * source and a warning is logged: a cache problem never breaks a request.
 * Keys are namespaced by the Redis client (`realtia:<env>:`).
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async getOrLoad<T>(
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const cached = await this.read<T>(key);
    if (cached !== undefined) {
      return cached;
    }
    const value = await load();
    await this.write(key, value, ttlSeconds);
    return value;
  }

  /** Removes a value at once (e.g. after a save); a failure is only logged. */
  async invalidate(key: string): Promise<void> {
    try {
      await this.redis.del(key);
    } catch (error) {
      this.logger.warn({ msg: 'Cache invalidate failed', key, err: error });
    }
  }

  private async read<T>(key: string): Promise<T | undefined> {
    try {
      const raw = await this.redis.get(key);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch (error) {
      this.logger.warn({
        msg: 'Cache read failed; loading from source',
        key,
        err: error,
      });
      return undefined;
    }
  }

  private async write(
    key: string,
    value: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.logger.warn({ msg: 'Cache write failed', key, err: error });
    }
  }
}
