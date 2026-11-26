import { randomInt } from 'node:crypto';
import { findPasswordProblem } from './password-policy.js';

// No look-alike characters (0/O, 1/l/I), so a password read aloud or copied
// by hand is less likely to be mistyped.
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*-_=+';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

export const GENERATED_PASSWORD_LENGTH = 16;

function pick(alphabet: string): string {
  return alphabet.charAt(randomInt(alphabet.length));
}

/** Fisher–Yates shuffle with a cryptographic random source. */
function shuffle(chars: string[]): string[] {
  const result = [...chars];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/**
 * A strong temporary password: one character from each group, the rest
 * random, cryptographically shuffled. Checked against the password policy.
 */
export function generatePassword(email = ''): string {
  for (;;) {
    const required = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)];
    const rest = Array.from(
      { length: GENERATED_PASSWORD_LENGTH - required.length },
      () => pick(ALL),
    );
    const password = shuffle([...required, ...rest]).join('');
    if (!findPasswordProblem(password, email)) {
      return password;
    }
  }
}
