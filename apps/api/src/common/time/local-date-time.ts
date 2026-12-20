import { offsetMinutes } from './agency-period.js';

/** A wall-clock time in the agency zone, as the assistant reads and writes it. */
export const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const pad = (value: number) => String(value).padStart(2, '0');

/** `instant` as YYYY-MM-DDTHH:MM in `timeZone`. */
export function toLocalDateTime(instant: Date, timeZone: string): string {
  const local = new Date(
    instant.getTime() + offsetMinutes(instant, timeZone) * 60_000,
  );
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-` +
    `${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:` +
    `${pad(local.getUTCMinutes())}`
  );
}

/**
 * The instant a YYYY-MM-DDTHH:MM wall-clock time names in `timeZone`; null
 * when it is not a real date and time (e.g. 2026-02-30T25:00).
 */
export function fromLocalDateTime(
  value: string,
  timeZone: string,
): Date | null {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const asUtc = new Date(guess);
  if (
    asUtc.getUTCMonth() !== month - 1 ||
    asUtc.getUTCDate() !== day ||
    asUtc.getUTCHours() !== hour ||
    asUtc.getUTCMinutes() !== minute
  ) {
    return null;
  }
  const first = guess - offsetMinutes(asUtc, timeZone) * 60_000;
  // Second pass settles zones whose offset differs at the guessed instant.
  return new Date(guess - offsetMinutes(new Date(first), timeZone) * 60_000);
}
