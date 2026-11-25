import { assertSafeToSeed } from './guard.js';

const LOCAL_URL = 'postgresql://realtia:realtia@localhost:5432/realtia';
const NEON_URL =
  'postgresql://user:pass@ep-cool-name-pooler.eu-central-1.aws.neon.tech/db';

describe('assertSafeToSeed', () => {
  it('allows a local database outside production', () => {
    expect(() => assertSafeToSeed(LOCAL_URL, 'development')).not.toThrow();
  });

  it('refuses when NODE_ENV is production', () => {
    expect(() => assertSafeToSeed(LOCAL_URL, 'production')).toThrow(
      /production/,
    );
  });

  it('refuses a remote database', () => {
    expect(() => assertSafeToSeed(NEON_URL, 'development')).toThrow(
      /non-local/,
    );
  });
});
