import { SetMetadata } from '@nestjs/common';

export const AUTH_RATE_LIMIT_KEY = 'rate-limit:auth';

/**
 * Applies the stricter `auth` throttler (AUTH_RATE_LIMIT_PER_MINUTE) on top
 * of the default one. Use on sign-in, sign-up and other auth endpoints.
 */
export const AuthRateLimit = () => SetMetadata(AUTH_RATE_LIMIT_KEY, true);
