import { SetMetadata } from '@nestjs/common';

export const UPLOAD_RATE_LIMIT_KEY = 'rate-limit:upload';

/**
 * Applies the stricter `upload` throttler (UPLOAD_RATE_LIMIT_PER_MINUTE) on
 * top of the default one. Use on routes that sign or confirm file uploads
 * (security rules §8).
 */
export const UploadRateLimit = () => SetMetadata(UPLOAD_RATE_LIMIT_KEY, true);
