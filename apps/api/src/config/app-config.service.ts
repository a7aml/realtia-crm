import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.schema.js';

/** Typed, validated access to configuration. The only place that reads env. */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get nodeEnv(): Env['NODE_ENV'] {
    return this.config.get('NODE_ENV', { infer: true });
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get port(): number {
    return this.config.get('PORT', { infer: true });
  }

  get appVersion(): string {
    return this.config.get('APP_VERSION', { infer: true });
  }

  get logLevel(): Env['LOG_LEVEL'] {
    return this.config.get('LOG_LEVEL', { infer: true });
  }

  get corsOrigins(): string[] {
    return this.config.get('CORS_ORIGINS', { infer: true });
  }

  get trustProxy(): number {
    return this.config.get('TRUST_PROXY', { infer: true });
  }

  get bodyLimit(): string {
    return this.config.get('BODY_LIMIT', { infer: true });
  }

  get databaseUrl(): string {
    return this.config.get('DATABASE_URL', { infer: true });
  }

  get databasePoolSize(): number {
    return this.config.get('DATABASE_POOL_SIZE', { infer: true });
  }

  get redisUrl(): string {
    return this.config.get('REDIS_URL', { infer: true });
  }

  get agency(): AgencyConfig {
    return {
      currency: this.config.get('AGENCY_CURRENCY', { infer: true }),
      timeZone: this.config.get('AGENCY_TIME_ZONE', { infer: true }),
      defaultSaleCommissionRate: this.config.get(
        'DEFAULT_SALE_COMMISSION_RATE',
        { infer: true },
      ),
      defaultRentalCommissionRate: this.config.get(
        'DEFAULT_RENTAL_COMMISSION_RATE',
        { infer: true },
      ),
      stuckDealDays: this.config.get('STUCK_DEAL_DAYS', { infer: true }),
    };
  }

  get rateLimit(): RateLimitConfig {
    return {
      perMinute: this.config.get('RATE_LIMIT_PER_MINUTE', { infer: true }),
      authPerMinute: this.config.get('AUTH_RATE_LIMIT_PER_MINUTE', {
        infer: true,
      }),
      uploadPerMinute: this.config.get('UPLOAD_RATE_LIMIT_PER_MINUTE', {
        infer: true,
      }),
    };
  }

  get cloudinary(): CloudinaryConfig {
    return {
      cloudName: this.config.get('CLOUDINARY_CLOUD_NAME', { infer: true }),
      apiKey: this.config.get('CLOUDINARY_API_KEY', { infer: true }),
      apiSecret: this.config.get('CLOUDINARY_API_SECRET', { infer: true }),
      folder: this.config.get('CLOUDINARY_FOLDER', { infer: true }),
    };
  }

  get aiService(): AiServiceConfig {
    return {
      url: this.config.get('AI_SERVICE_URL', { infer: true }),
      token: this.config.get('AI_SERVICE_TOKEN', { infer: true }),
      timeoutMs: this.config.get('AI_SERVICE_TIMEOUT_MS', { infer: true }),
    };
  }

  get auth(): AuthConfig {
    const get = <K extends keyof Env>(key: K): Env[K] =>
      this.config.get(key, { infer: true });
    return {
      accessTokenSecret: get('JWT_ACCESS_SECRET'),
      tokenHashSecret: get('REFRESH_TOKEN_SECRET'),
      accessTokenTtlSeconds: get('ACCESS_TOKEN_TTL_SECONDS'),
      refreshTokenTtlDays: get('REFRESH_TOKEN_TTL_DAYS'),
      loginMaxFailedAttempts: get('LOGIN_MAX_FAILED_ATTEMPTS'),
      loginLockoutMinutes: get('LOGIN_LOCKOUT_MINUTES'),
      cookieSecure: get('COOKIE_SECURE'),
    };
  }
}

export interface AgencyConfig {
  currency: string;
  timeZone: string;
  /** Percents as decimal strings (commissions.md §1). */
  defaultSaleCommissionRate: string;
  defaultRentalCommissionRate: string;
  /** Open deals unchanged this long are stuck (reports.md §3). */
  stuckDealDays: number;
}

export interface RateLimitConfig {
  perMinute: number;
  /** Stricter limit for sign-in, sign-up and other auth endpoints. */
  authPerMinute: number;
  /** Limit for signing and confirming file uploads. */
  uploadPerMinute: number;
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  /** Root folder for every key, e.g. realtia/dev. */
  folder: string;
}

export interface AiServiceConfig {
  /** The service's private-network base URL, e.g. http://ai.railway.internal:8000. */
  url: string;
  token: string;
  timeoutMs: number;
}

export interface AuthConfig {
  accessTokenSecret: string;
  tokenHashSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  loginMaxFailedAttempts: number;
  loginLockoutMinutes: number;
  cookieSecure: boolean;
}
