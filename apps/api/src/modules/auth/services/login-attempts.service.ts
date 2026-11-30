import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../../common/redis/redis.constants.js';
import { normalizeEmail } from '../../../common/utils/normalize-email.js';
import { AppConfigService } from '../../../config/app-config.service.js';
import { authErrors } from '../auth.errors.js';

/**
 * Locks an email after too many failed sign-ins (security rules §1).
 * Counted per email whether or not the account exists, so the lock itself
 * reveals nothing. Stored in Redis, shared by all API instances.
 */
@Injectable()
export class LoginAttemptsService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: AppConfigService,
  ) {}

  async assertNotLocked(email: string): Promise<void> {
    const failures = Number(await this.redis.get(this.key(email)));
    if (failures >= this.config.auth.loginMaxFailedAttempts) {
      throw authErrors.tooManyAttempts();
    }
  }

  /** Counts a failure; true when this one locks the account. */
  async recordFailure(email: string): Promise<boolean> {
    const key = this.key(email);
    const failures = await this.redis.incr(key);
    const { loginMaxFailedAttempts, loginLockoutMinutes } = this.config.auth;
    // Start the window on the first failure; restart it when the lock begins.
    if (failures === 1 || failures === loginMaxFailedAttempts) {
      await this.redis.expire(key, loginLockoutMinutes * 60);
    }
    return failures === loginMaxFailedAttempts;
  }

  async clear(email: string): Promise<void> {
    await this.redis.del(this.key(email));
  }

  /** The email is hashed so raw addresses never sit in Redis. */
  private key(email: string): string {
    const digest = createHash('sha256')
      .update(normalizeEmail(email))
      .digest('hex');
    return `auth:login-failures:${digest}`;
  }
}
