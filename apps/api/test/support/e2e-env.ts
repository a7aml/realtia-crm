const TEST_DATABASE_SUFFIX = '_test';

/** Same server, separate database: `<name>_test`. Demo data is never touched. */
export function toTestDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  const name = parsed.pathname.slice(1);
  parsed.pathname = `/${name.endsWith(TEST_DATABASE_SUFFIX) ? name : name + TEST_DATABASE_SUFFIX}`;
  return parsed.toString();
}

export function assertTestDatabase(url: string): void {
  if (!new URL(url).pathname.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `E2E tests only run against a "*${TEST_DATABASE_SUFFIX}" database.`,
    );
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} must be set for e2e tests (apps/api/.env or CI env).`,
    );
  }
  return value;
}

/**
 * Environment for e2e tests. Connection URLs come from apps/api/.env locally
 * or from the CI job; everything else is fixed here so results do not depend
 * on a developer's settings.
 */
export function buildE2eEnv(): Record<string, string> {
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env file (CI): the job provides the variables.
  }
  const databaseUrl = toTestDatabaseUrl(requireEnv('DATABASE_URL'));
  return {
    NODE_ENV: 'test',
    LOG_LEVEL: 'fatal',
    CORS_ORIGINS: 'http://localhost:3000',
    DATABASE_URL: databaseUrl,
    DIRECT_URL: databaseUrl,
    REDIS_URL: requireEnv('REDIS_URL'),
    JWT_ACCESS_SECRET: 'e2e-access-secret-0123456789-abcdefghijklmn',
    REFRESH_TOKEN_SECRET: 'e2e-token-hash-secret-0123456789-abcdefghij',
    COOKIE_SECURE: 'false',
    // Fake values: e2e tests never call Cloudinary.
    CLOUDINARY_CLOUD_NAME: 'e2e-cloud',
    CLOUDINARY_API_KEY: 'e2e-key',
    CLOUDINARY_API_SECRET: 'e2e-secret',
    CLOUDINARY_FOLDER: 'realtia/test',
    // Fake values: e2e tests replace the AI client.
    AI_SERVICE_URL: 'http://localhost:8099',
    AI_SERVICE_TOKEN: 'e2e-ai-service-token-0123456789-abcdefghij',
    // Lockout is tested; IP rate limits are tested on the storage directly.
    LOGIN_MAX_FAILED_ATTEMPTS: '5',
    RATE_LIMIT_PER_MINUTE: '100000',
    AUTH_RATE_LIMIT_PER_MINUTE: '100000',
    UPLOAD_RATE_LIMIT_PER_MINUTE: '100000',
  };
}
