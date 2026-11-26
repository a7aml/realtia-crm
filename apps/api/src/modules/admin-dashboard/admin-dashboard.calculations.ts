import { Prisma } from '../../generated/prisma/client.js';

/**
 * Small derivations over figures the database already aggregated. No rows
 * are loaded or summed here (docs/business/admin.md §4).
 */

const PERCENT_DECIMALS = 1;

/** % change vs the previous period; null when there is nothing to compare. */
export function percentChange(
  current: string,
  previous: string,
): number | null {
  const before = new Prisma.Decimal(previous);
  if (before.isZero()) {
    return null;
  }
  return new Prisma.Decimal(current)
    .minus(before)
    .dividedBy(before)
    .times(100)
    .toDecimalPlaces(PERCENT_DECIMALS)
    .toNumber();
}

/** won ÷ (won + lost) as a 0–1 ratio; null when nothing closed. */
export function winRate(won: number, lost: number): number | null {
  const closed = won + lost;
  return closed === 0 ? null : Math.round((won / closed) * 10_000) / 10_000;
}

/** Change of a rate in percentage points; null if either side is missing. */
export function pointsChange(
  current: number | null,
  previous: number | null,
): number | null {
  if (current === null || previous === null) {
    return null;
  }
  return Math.round((current - previous) * 1000) / 10;
}

/** "YYYY-MM" keys for `count` months ending with the month of `last`. */
export function monthKeys(
  firstMonth: { year: number; month: number },
  count: number,
): string[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(
      Date.UTC(firstMonth.year, firstMonth.month - 1 + index, 1),
    );
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/** Every month in `keys`, with zero for months the database returned none. */
export function fillMonths(
  keys: string[],
  rows: { month: string; value: string; count: number }[],
): { month: string; value: string; count: number }[] {
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  return keys.map(
    (month) => byMonth.get(month) ?? { month, value: '0', count: 0 },
  );
}
