import { findPasswordProblem } from './password-policy.js';

const EMAIL = 'sarah.lim@example.com';

describe('findPasswordProblem', () => {
  it('accepts a long, uncommon password', () => {
    expect(findPasswordProblem('river-lamp-quietly-91', EMAIL)).toBeNull();
  });

  it.each([
    ['too short', 'short-pw-1'],
    ['too long', 'x'.repeat(129)],
    ['one repeated character', 'aaaaaaaaaaaaaa'],
    ['common', 'Password1234'],
    ['contains the email name', 'my-Sarah.Lim-2026'],
  ])('rejects a password that is %s', (_reason, password) => {
    expect(findPasswordProblem(password, EMAIL)).toEqual(expect.any(String));
  });
});
