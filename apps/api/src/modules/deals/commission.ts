import {
  CommissionBasis,
  ListingType,
  Prisma,
} from '../../generated/prisma/client.js';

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

/**
 * commissions.md §1–§2: a sale deal uses the sale rate (% of the price), a
 * rent deal the rental rate (% of the monthly rent); the agency default
 * when the agent has none.
 */
export function commissionRateFor(
  dealType: ListingType,
  agentRates: { sale: string | null; rental: string | null },
  defaults: { sale: string; rental: string },
): { basis: CommissionBasis; rate: string } {
  const isSale = dealType === ListingType.SALE;
  const rate = isSale
    ? (agentRates.sale ?? defaults.sale)
    : (agentRates.rental ?? defaults.rental);
  return {
    basis: isSale ? CommissionBasis.SALE : CommissionBasis.RENTAL,
    rate: new Prisma.Decimal(rate).toFixed(2),
  };
}
