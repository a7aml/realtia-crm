import { generateToken, hashToken, safeEqual } from './secure-token.js';

const SECRET = 'test-secret-that-is-at-least-32-characters';

describe('secure tokens', () => {
  it('generates unique 256-bit URL-safe tokens', () => {
    const first = generateToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(first);
  });

  it('hashes deterministically with the secret, never returning the token', () => {
    const token = generateToken();

    expect(hashToken(token, SECRET)).toBe(hashToken(token, SECRET));
    expect(hashToken(token, SECRET)).not.toContain(token);
    expect(hashToken(token, `${SECRET}-other`)).not.toBe(
      hashToken(token, SECRET),
    );
  });

  it('compares strings safely, including different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
