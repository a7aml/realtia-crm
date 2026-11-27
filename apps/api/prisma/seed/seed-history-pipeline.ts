import {
  ContractStatus,
  ContractType,
  DealStage,
  ListingType,
  OfferParty,
  OfferStatus,
  Prisma,
} from '../../src/generated/prisma/client.js';
import { DEMO_CURRENCY } from './helpers.js';
import type { HistoryDeal } from './history-data.js';
import type { Db } from './types.js';

const DAY_MS = 86_400_000;
const LEASE_DAYS = 365;
const SHORT_LEASE_DAYS = 30;
const RECENT_SALE_DAYS = 60;

const percentOf = (amount: string, percent: number) =>
  new Prisma.Decimal(amount)
    .mul(percent)
    .div(100)
    .toDecimalPlaces(0)
    .toFixed(2);
const plusDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_MS);

type OfferRow = Prisma.OfferCreateManyInput;
type ContractRow = Prisma.ContractCreateManyInput;

/** Offers that match the deal's stage (offers.md): pending, a chain, accepted. */
function offersFor(deal: HistoryDeal, dealId: string, now: Date): OfferRow[] {
  const base = {
    dealId,
    currency: DEMO_CURRENCY,
    createdAt: plusDays(deal.stageChangedAt, -1),
  };
  switch (deal.stage) {
    case DealStage.OFFER:
      return [
        {
          ...base,
          madeBy: OfferParty.CLIENT,
          amount: percentOf(deal.expectedValue, 94),
          expiresAt: plusDays(now, 7),
        },
      ];
    case DealStage.NEGOTIATION:
      return [
        {
          ...base,
          madeBy: OfferParty.CLIENT,
          amount: percentOf(deal.expectedValue, 92),
          status: OfferStatus.COUNTERED,
          respondedAt: deal.stageChangedAt,
        },
      ];
    case DealStage.CONTRACT:
    case DealStage.WON:
      return [
        {
          ...base,
          madeBy: OfferParty.CLIENT,
          amount: deal.finalValue ?? percentOf(deal.expectedValue, 97),
          status: OfferStatus.ACCEPTED,
          respondedAt: deal.stageChangedAt,
        },
      ];
    default:
      return [];
  }
}

/**
 * A contract in a status that fits the deal (contracts.md §3): drafts and
 * sent ones on open deals; signed, completed, active, terminated and expired
 * ones on won deals, sales and rentals both.
 */
function contractFor(
  deal: HistoryDeal,
  dealId: string,
  index: number,
  now: Date,
): ContractRow | null {
  const isRental = deal.property.listingType === ListingType.RENT;
  const type = isRental ? ContractType.RENTAL : ContractType.SALE;
  const base = {
    dealId,
    type,
    currency: DEMO_CURRENCY,
    terms: 'Standard terms. Demo contract.',
  };
  if (deal.stage === DealStage.CONTRACT) {
    const startDate = plusDays(now, 30);
    return {
      ...base,
      status: index % 2 === 0 ? ContractStatus.DRAFT : ContractStatus.SENT,
      price: percentOf(deal.expectedValue, 97),
      startDate,
      endDate: isRental ? plusDays(startDate, LEASE_DAYS) : null,
    };
  }
  if (deal.stage !== DealStage.WON || !deal.finalValue || !deal.closedAt) {
    return null;
  }
  const signedAt = deal.closedAt;
  const signed = { ...base, price: deal.finalValue, signedAt };
  if (!isRental) {
    const recent =
      now.getTime() - signedAt.getTime() < RECENT_SALE_DAYS * DAY_MS;
    return {
      ...signed,
      status: recent ? ContractStatus.SIGNED : ContractStatus.COMPLETED,
      startDate: plusDays(signedAt, 14),
    };
  }
  const startDate = plusDays(signedAt, 7);
  const shortEnd = plusDays(startDate, SHORT_LEASE_DAYS);
  const variant = index % 4;
  if (variant === 1 && shortEnd < now) {
    return {
      ...signed,
      status: ContractStatus.EXPIRED,
      startDate,
      endDate: shortEnd,
    };
  }
  if (variant === 2 && startDate < now) {
    return {
      ...signed,
      status: ContractStatus.TERMINATED,
      startDate,
      endDate: plusDays(startDate, LEASE_DAYS),
      terminationReason: 'Tenant relocated for work; early exit agreed.',
    };
  }
  if (variant === 3 && shortEnd < now) {
    return {
      ...signed,
      status: ContractStatus.COMPLETED,
      startDate,
      endDate: shortEnd,
    };
  }
  return {
    ...signed,
    status: startDate < now ? ContractStatus.ACTIVE : ContractStatus.SIGNED,
    startDate,
    endDate: plusDays(startDate, LEASE_DAYS),
  };
}

/** Offers and contracts for the history deals, consistent with their stage. */
export async function createPipelineRecords(
  db: Db,
  deals: HistoryDeal[],
  dealIds: Map<string, string>,
  now: Date,
): Promise<void> {
  const offers: OfferRow[] = [];
  const counters: { dealId: string; deal: HistoryDeal }[] = [];
  const contracts: ContractRow[] = [];
  deals.forEach((deal, index) => {
    const dealId = dealIds.get(deal.key);
    if (!dealId) return;
    offers.push(...offersFor(deal, dealId, now));
    if (deal.stage === DealStage.NEGOTIATION) counters.push({ dealId, deal });
    const contract = contractFor(deal, dealId, index, now);
    if (contract) contracts.push(contract);
  });
  const created = await db.offer.createManyAndReturn({
    data: offers,
    select: { id: true, dealId: true, status: true },
  });
  // The owner's pending answer to each countered opening offer.
  const openings = new Map(
    created
      .filter((offer) => offer.status === OfferStatus.COUNTERED)
      .map((offer) => [offer.dealId, offer.id]),
  );
  await db.offer.createMany({
    data: counters.map(({ dealId, deal }) => ({
      dealId,
      parentOfferId: openings.get(dealId) ?? null,
      madeBy: OfferParty.OWNER,
      amount: percentOf(deal.expectedValue, 98),
      currency: DEMO_CURRENCY,
      expiresAt: plusDays(now, 5),
    })),
  });
  await db.contract.createMany({ data: contracts });
}
