import { COMMON_PASSWORDS } from './common-passwords.js';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

// Parts of an email shorter than this are too generic to forbid.
const MIN_EMAIL_PART_LENGTH = 4;

type PasswordRule = (password: string, email: string) => string | null;

const RULES: PasswordRule[] = [
  (password) =>
    password.length < PASSWORD_MIN_LENGTH
      ? `Use at least ${PASSWORD_MIN_LENGTH} characters.`
      : null,
  (password) =>
    password.length > PASSWORD_MAX_LENGTH
      ? `Use at most ${PASSWORD_MAX_LENGTH} characters.`
      : null,
  (password) =>
    /^(.)\1+$/.test(password) ? 'Do not repeat a single character.' : null,
  (password) =>
    COMMON_PASSWORDS.has(password.toLowerCase())
      ? 'This password is too common. Choose another one.'
      : null,
  (password, email) => {
    const localPart = email.split('@')[0]?.toLowerCase() ?? '';
    return localPart.length >= MIN_EMAIL_PART_LENGTH &&
      password.toLowerCase().includes(localPart)
      ? 'Do not include your email address in your password.'
      : null;
  },
];

/** The first rule the password breaks, or null when it is acceptable. */
export function findPasswordProblem(
  password: string,
  email: string,
): string | null {
  for (const rule of RULES) {
    const problem = rule(password, email);
    if (problem) {
      return problem;
    }
  }
  return null;
}
