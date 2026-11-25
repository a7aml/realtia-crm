import { validateEnv } from './env.schema.js';

const VALID_ENV = {
  CORS_ORIGINS: 'http://localhost:3000, https://app.example.com',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
};

describe('validateEnv', () => {
  it('applies defaults and parses typed values', () => {
    const env = validateEnv({ ...VALID_ENV, PORT: '4000' });

    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGINS).toEqual([
      'http://localhost:3000',
      'https://app.example.com',
    ]);
  });

  it('fails listing every missing variable', () => {
    expect(() => validateEnv({})).toThrow(/CORS_ORIGINS[\s\S]*DATABASE_URL/);
  });
});
