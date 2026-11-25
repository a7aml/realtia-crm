import { hashPassword, verifyPassword } from './password-hasher.js';

describe('password hasher', () => {
  it('produces an argon2id hash that verifies the same password', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(
      verifyPassword(hash, 'correct horse battery staple'),
    ).resolves.toBe(true);
  });

  it('rejects a different password', async () => {
    const hash = await hashPassword('correct horse battery staple');

    await expect(verifyPassword(hash, 'wrong password')).resolves.toBe(false);
  });

  it('never returns the plain password', async () => {
    const hash = await hashPassword('plain-text-secret');

    expect(hash).not.toContain('plain-text-secret');
  });
});
