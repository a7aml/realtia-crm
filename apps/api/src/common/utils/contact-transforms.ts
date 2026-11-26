import { normalizeEmail } from './normalize-email.js';
import { normalizePhone } from './phone.js';
import { trimOrNull } from './transforms.js';

/** A stored phone: "+" and 7 to 15 digits (E.164). */
export const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

type TransformInput = { value: unknown };

/** Empty clears; otherwise stored trimmed and lower-case. */
export const toEmail = ({ value }: TransformInput): unknown => {
  const cleaned = trimOrNull({ value });
  return typeof cleaned === 'string' ? normalizeEmail(cleaned) : cleaned;
};

/**
 * Empty clears; a valid number becomes E.164 (no country code = +65).
 * An invalid one is kept as typed so an E164_PATTERN check rejects it.
 */
export const toPhone = ({ value }: TransformInput): unknown => {
  const cleaned = trimOrNull({ value });
  return typeof cleaned === 'string'
    ? (normalizePhone(cleaned) ?? cleaned)
    : cleaned;
};
