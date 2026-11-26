import { parsePhoneNumberFromString } from 'libphonenumber-js';

/** Numbers typed without a country code are Singapore numbers (owners.md, clients.md). */
const DEFAULT_COUNTRY = 'SG';

/**
 * The phone in E.164 (e.g. "+6591234567"), or null when it is not a valid
 * number. Phones are stored in this form so duplicates can be compared.
 */
export function normalizePhone(input: string): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), DEFAULT_COUNTRY);
  return parsed?.isValid() ? parsed.number : null;
}

/** Digits only, for "contains" search on stored E.164 numbers. */
export function phoneDigits(input: string): string {
  return input.replace(/\D/g, '');
}
