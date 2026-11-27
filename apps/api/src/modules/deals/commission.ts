import { Prisma } from '../../generated/prisma/client.js';

/**
 * commissions.md §1: finalValue × rate / 100, to the cent (half up). Decimal
 * maths: money is never a float.
 */
export function commissionAmount(
  finalValue: string,
  ratePercent: string,
): string {
  return new Prisma.Decimal(finalValue)
    .mul(new Prisma.Decimal(ratePercent))
    .div(100)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

/** The agent's rate, or the agency default when the agent has none. */
export function commissionRate(
  agentRate: string | null,
  agencyDefault: string,
): string {
  return new Prisma.Decimal(agentRate ?? agencyDefault).toFixed(2);
}
