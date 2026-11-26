import { Prisma } from '../../generated/prisma/client.js';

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
