import { validateEnv } from './env.schema.js';

const VALID_ENV = {
  CORS_ORIGINS: 'http://localhost:3000, https://app.example.com',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  REFRESH_TOKEN_SECRET: 'b'.repeat(32),
  CLOUDINARY_CLOUD_NAME: 'demo',
  CLOUDINARY_API_KEY: '123',
  CLOUDINARY_API_SECRET: 'secret',
  CLOUDINARY_FOLDER: 'realtia/dev',
  AI_SERVICE_URL: 'http://localhost:8000',
  AI_SERVICE_TOKEN: 'c'.repeat(32),
};

describe('validateEnv', () => {
  it('applies defaults and parses typed values', () => {
    const env = validateEnv({ ...VALID_ENV, PORT: '4000' });

    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.ACCESS_TOKEN_TTL_SECONDS).toBe(900);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.CORS_ORIGINS).toEqual([
      'http://localhost:3000',
      'https://app.example.com',
    ]);
  });

  it('reads COOKIE_SECURE="false" as false', () => {
    expect(
      validateEnv({ ...VALID_ENV, COOKIE_SECURE: 'false' }).COOKIE_SECURE,
    ).toBe(false);
  });

  it('fails listing every missing variable', () => {
    expect(() => validateEnv({})).toThrow(/CORS_ORIGINS[\s\S]*DATABASE_URL/);
  });

  it('rejects secrets shorter than 32 characters', () => {
    expect(() =>
      validateEnv({ ...VALID_ENV, JWT_ACCESS_SECRET: 'too-short' }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects using the same secret for access tokens and token hashes', () => {
    expect(() =>
      validateEnv({
        ...VALID_ENV,
        REFRESH_TOKEN_SECRET: VALID_ENV.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/must differ/);
  });

  it('requires secure cookies in production', () => {
    expect(() =>
      validateEnv({
        ...VALID_ENV,
        NODE_ENV: 'production',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SECURE/);
  });

  it('refuses a Cloudinary folder with unsafe characters', () => {
    expect(() =>
      validateEnv({ ...VALID_ENV, CLOUDINARY_FOLDER: '../realtia' }),
    ).toThrow(/CLOUDINARY_FOLDER/);
  });

  it('requires the Cloudinary credentials', () => {
    const { CLOUDINARY_API_SECRET: _secret, ...withoutSecret } = VALID_ENV;
    expect(() => validateEnv(withoutSecret)).toThrow(/CLOUDINARY_API_SECRET/);
  });

  it('requires the AI service with a long enough token', () => {
    const { AI_SERVICE_URL: _url, ...withoutUrl } = VALID_ENV;
    expect(() => validateEnv(withoutUrl)).toThrow(/AI_SERVICE_URL/);
    expect(() =>
      validateEnv({ ...VALID_ENV, AI_SERVICE_TOKEN: 'short' }),
    ).toThrow(/AI_SERVICE_TOKEN/);
    expect(validateEnv(VALID_ENV).AI_SERVICE_TIMEOUT_MS).toBe(30_000);
  });
});
