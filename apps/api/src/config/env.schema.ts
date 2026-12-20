import { z } from 'zod';
import { STORAGE_FOLDER_PATTERN } from '../common/storage/storage.constants.js';

/** A percent from 0 to 100 with up to 2 decimals, kept as a string. */
const percent = (fallback: string) =>
  z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, 'a percent with up to 2 decimals')
    .refine((value) => Number(value) <= 100, 'a percent from 0 to 100')
    .default(fallback);

const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
] as const;

// HS256 keys and token-hash keys need at least 32 bytes.
const MIN_SECRET_LENGTH = 32;

const positiveInt = (fallback: number) =>
  z.coerce.number().int().positive().default(fallback);

/** "true" / "false" only: z.coerce.boolean() would read "false" as true. */
const booleanString = (fallback: boolean) =>
  z
    .enum(['true', 'false'])
    .default(fallback ? 'true' : 'false')
    .transform((value) => value === 'true');

const serverSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  APP_VERSION: z.string().min(1).default('dev'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  CORS_ORIGINS: z
    .string()
    .min(1)
    .transform((value) => value.split(',').map((origin) => origin.trim())),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  BODY_LIMIT: z.string().min(1).default('1mb'),
  RATE_LIMIT_PER_MINUTE: positiveInt(100),
  // Signing and confirming photo uploads, per IP.
  UPLOAD_RATE_LIMIT_PER_MINUTE: positiveInt(30),
  // The agency's currency and time zone (docs/business/admin.md §5).
  AGENCY_CURRENCY: z.string().length(3).default('SGD'),
  AGENCY_TIME_ZONE: z.string().min(1).default('Asia/Singapore'),
  // Percents used for an agent without a rate (commissions.md §1): of the
  // sale price, and of the monthly rent (100 = one month).
  DEFAULT_SALE_COMMISSION_RATE: percent('2'),
  DEFAULT_RENTAL_COMMISSION_RATE: percent('100'),
  // Open deals with no stage change for this many days are stuck (reports.md §3).
  STUCK_DEAL_DAYS: positiveInt(14),
});

const dataSchema = z.object({
  DATABASE_URL: z.url(),
  // Connections per instance: instances × pool size must stay under the DB limit.
  DATABASE_POOL_SIZE: positiveInt(10),
  REDIS_URL: z.url(),
});

const authSchema = z.object({
  JWT_ACCESS_SECRET: z.string().min(MIN_SECRET_LENGTH),
  // Keys the hashes of refresh tokens stored in the DB.
  REFRESH_TOKEN_SECRET: z.string().min(MIN_SECRET_LENGTH),
  ACCESS_TOKEN_TTL_SECONDS: positiveInt(900),
  REFRESH_TOKEN_TTL_DAYS: positiveInt(7),
  LOGIN_MAX_FAILED_ATTEMPTS: positiveInt(5),
  LOGIN_LOCKOUT_MINUTES: positiveInt(15),
  AUTH_RATE_LIMIT_PER_MINUTE: positiveInt(10),
  COOKIE_SECURE: booleanString(true),
});

// Listing photos (docs/business/storage.md). Find them in the Cloudinary console.
const storageSchema = z.object({
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  // Root folder for this environment's files, e.g. realtia/dev.
  CLOUDINARY_FOLDER: z.string().regex(STORAGE_FOLDER_PATTERN),
});

// The internal AI service (docs/adr/0011-ai-assistant.md).
const aiSchema = z.object({
  AI_SERVICE_URL: z.url(),
  // Shared with apps/ai; sent on every call.
  AI_SERVICE_TOKEN: z.string().min(MIN_SECRET_LENGTH),
  AI_SERVICE_TIMEOUT_MS: positiveInt(30_000),
});

export const envSchema = serverSchema
  .extend(dataSchema.shape)
  .extend(authSchema.shape)
  .extend(storageSchema.shape)
  .extend(aiSchema.shape)
  .superRefine((env, context) => {
    if (env.JWT_ACCESS_SECRET === env.REFRESH_TOKEN_SECRET) {
      context.addIssue({
        code: 'custom',
        path: ['REFRESH_TOKEN_SECRET'],
        message: 'must differ from JWT_ACCESS_SECRET',
      });
    }
    if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
      context.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'must be true in production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Used by ConfigModule at startup: an invalid environment stops the app
 * with a list of every missing or invalid variable.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (result.success) {
    return result.data;
  }
  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment variables:\n${problems}`);
}
