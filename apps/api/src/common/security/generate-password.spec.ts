import {
  generatePassword,
  GENERATED_PASSWORD_LENGTH,
} from './generate-password.js';
import { findPasswordProblem } from './password-policy.js';

describe('generatePassword', () => {
  it('is long enough, mixes character groups and passes the policy', () => {
    for (let run = 0; run < 50; run += 1) {
      const password = generatePassword('agent@example.com');

      expect(password).toHaveLength(GENERATED_PASSWORD_LENGTH);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[^A-Za-z0-9]/);
      expect(findPasswordProblem(password, 'agent@example.com')).toBeNull();
    }
  });

  it('never repeats', () => {
    const passwords = new Set(
      Array.from({ length: 200 }, () => generatePassword()),
    );

    expect(passwords.size).toBe(200);
  });
});
