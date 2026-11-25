import type { IdsByKey } from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEMO_CURRENCY = 'SGD';
export const DEMO_COUNTRY = 'SG';
export const DEMO_CITY = 'Singapore';

/** A date `days` from today (negative = past) at the given UTC hour. */
export function daysFromNow(days: number, hourUtc = 2): Date {
  const date = new Date(Date.now() + days * DAY_MS);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date;
}

/** Item at `index`, wrapping around: spreads rows over a short list. */
export function pickByIndex<T>(items: readonly T[], index: number): T {
  const item = items[index % items.length];
  if (item === undefined) {
    throw new Error('pickByIndex: empty list');
  }
  return item;
}

/** Looks up a seed key and fails loudly if a data file references a missing row. */
export function requireId(ids: IdsByKey, key: string): string {
  const id = ids.get(key);
  if (id === undefined) {
    throw new Error(`Seed data references unknown key "${key}"`);
  }
  return id;
}
