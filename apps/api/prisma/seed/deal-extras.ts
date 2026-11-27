import {
  CommissionBasis,
  CommissionStatus,
  ContractStatus,
  ContractType,
  DealStage,
  OfferParty,
  OfferStatus,
  Prisma,
  ViewingStatus,
} from '../../src/generated/prisma/client.js';
import { DEMO_CURRENCY, daysFromNow } from './helpers.js';
import type { Db } from './types.js';

/** Everything a stage's extra records need to know about their deal. */
export interface DealContext {
  dealId: string;
  clientId: string;
  propertyId: string;
  agentProfileId: string;
  agentUserId: string;
  price: Prisma.Decimal;
}

type DealExtra = (db: Db, deal: DealContext) => Promise<unknown>;

/** Agreed price as a percentage of the asking price. */
export const ACCEPTED_PRICE_PERCENT = 97;
const DEPOSIT_PERCENT = 5;

export function percentOf(
  amount: Prisma.Decimal,
  percent: number,
): Prisma.Decimal {
  return amount.mul(percent).div(100).toDecimalPlaces(2);
}

function createViewing(
  db: Db,
  deal: DealContext,
  data: Partial<Prisma.ViewingUncheckedCreateInput>,
) {
  return db.viewing.create({
    data: {
      propertyId: deal.propertyId,
      clientId: deal.clientId,
      agentId: deal.agentProfileId,
      dealId: deal.dealId,
      scheduledAt: daysFromNow(-20),
      ...data,
    },
  });
}

const completedViewing: DealExtra = (db, deal) =>
  createViewing(db, deal, {
    status: ViewingStatus.COMPLETED,
    rating: 5,
    feedback: 'Loved the layout and the light. Wants to make an offer.',
  });

const upcomingViewing: DealExtra = (db, deal) =>
  createViewing(db, deal, {
    status: ViewingStatus.CONFIRMED,
    scheduledAt: daysFromNow(3, 9),
  });

const disappointingViewing: DealExtra = (db, deal) =>
  createViewing(db, deal, {
    status: ViewingStatus.COMPLETED,
    rating: 2,
    feedback: 'Unit smaller than expected; too far from work.',
  });

function createOffer(
  db: Db,
  deal: DealContext,
  data: Omit<Prisma.OfferUncheckedCreateInput, 'dealId' | 'currency'>,
) {
  return db.offer.create({
    data: {
      dealId: deal.dealId,
      currency: DEMO_CURRENCY,
      createdById: deal.agentUserId,
      ...data,
    },
    select: { id: true },
  });
}

/**
 * An opening offer that lapsed, a second the owner rejected, and a third
 * still pending (offers.md §4: expired, rejected, pending).
 */
const offerHistory: DealExtra = async (db, deal) => {
  await createOffer(db, deal, {
    madeBy: OfferParty.CLIENT,
    amount: percentOf(deal.price, 88),
    status: OfferStatus.EXPIRED,
    expiresAt: daysFromNow(-9),
    respondedAt: daysFromNow(-9),
  });
  await createOffer(db, deal, {
    madeBy: OfferParty.CLIENT,
    amount: percentOf(deal.price, 91),
    status: OfferStatus.REJECTED,
    conditions: 'Subject to bank valuation.',
    respondedAt: daysFromNow(-5),
  });
  return createOffer(db, deal, {
    madeBy: OfferParty.CLIENT,
    amount: percentOf(deal.price, 95),
    expiresAt: daysFromNow(5),
  });
};

const acceptedOffer: DealExtra = (db, deal) =>
  createOffer(db, deal, {
    madeBy: OfferParty.CLIENT,
    amount: percentOf(deal.price, ACCEPTED_PRICE_PERCENT),
    status: OfferStatus.ACCEPTED,
    respondedAt: daysFromNow(-8),
  });

/** Client offers, owner counters, client counters back (still pending). */
const counterOfferChain: DealExtra = async (db, deal) => {
  const opening = await createOffer(db, deal, {
    madeBy: OfferParty.CLIENT,
    amount: percentOf(deal.price, 92),
    status: OfferStatus.COUNTERED,
    respondedAt: daysFromNow(-6),
  });
  const ownerCounter = await createOffer(db, deal, {
    madeBy: OfferParty.OWNER,
    amount: percentOf(deal.price, 98),
    status: OfferStatus.COUNTERED,
    parentOfferId: opening.id,
    respondedAt: daysFromNow(-3),
  });
  return createOffer(db, deal, {
    madeBy: OfferParty.CLIENT,
    amount: percentOf(deal.price, 95),
    parentOfferId: ownerCounter.id,
    expiresAt: daysFromNow(4),
  });
};

function createSaleContract(
  db: Db,
  deal: DealContext,
  data: Partial<Prisma.ContractUncheckedCreateInput>,
) {
  const agreedPrice = percentOf(deal.price, ACCEPTED_PRICE_PERCENT);
  return db.contract.create({
    data: {
      dealId: deal.dealId,
      type: ContractType.SALE,
      price: agreedPrice,
      deposit: percentOf(agreedPrice, DEPOSIT_PERCENT),
      currency: DEMO_CURRENCY,
      startDate: daysFromNow(30),
      terms: 'Standard sale and purchase terms. Demo contract.',
      ...data,
    },
  });
}

const sentContract: DealExtra = (db, deal) =>
  createSaleContract(db, deal, { status: ContractStatus.SENT });

const signedContract: DealExtra = (db, deal) =>
  createSaleContract(db, deal, {
    status: ContractStatus.SIGNED,
    signedAt: daysFromNow(-4),
    startDate: daysFromNow(-2),
  });

const commission: DealExtra = async (db, deal) => {
  const agent = await db.agentProfile.findUniqueOrThrow({
    where: { id: deal.agentProfileId },
    select: { saleCommissionRate: true },
  });
  // The won demo deal is a sale (deal-plans.ts): the sale rate applies.
  const rate = agent.saleCommissionRate ?? new Prisma.Decimal(0);
  const finalValue = percentOf(deal.price, ACCEPTED_PRICE_PERCENT);
  const { closedAt } = await db.deal.findUniqueOrThrow({
    where: { id: deal.dealId },
    select: { closedAt: true },
  });
  return db.commission.create({
    data: {
      dealId: deal.dealId,
      agentId: deal.agentProfileId,
      amount: finalValue.mul(rate).div(100).toDecimalPlaces(2),
      rate,
      basis: CommissionBasis.SALE,
      currency: DEMO_CURRENCY,
      status: CommissionStatus.APPROVED,
      wonAt: closedAt,
      approvedAt: daysFromNow(-1),
    },
  });
};

/** Records each stage has on top of the deal itself. */
export const EXTRAS_BY_STAGE: Record<DealStage, DealExtra[]> = {
  [DealStage.NEW]: [],
  [DealStage.VIEWING]: [upcomingViewing],
  [DealStage.OFFER]: [completedViewing, offerHistory],
  [DealStage.NEGOTIATION]: [completedViewing, counterOfferChain],
  [DealStage.CONTRACT]: [completedViewing, acceptedOffer, sentContract],
  [DealStage.WON]: [
    completedViewing,
    acceptedOffer,
    signedContract,
    commission,
  ],
  [DealStage.LOST]: [disappointingViewing],
};
