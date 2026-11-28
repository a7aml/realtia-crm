import {
  ClientIntent,
  ClientStatus,
  DealLostReason,
  DealStage,
  ListingType,
  PropertyStatus,
  PropertyType,
} from '../../src/generated/prisma/client.js';

/**
 * Pure generator for 12 months of agency history (no database access), so
 * the admin dashboard has trends, win rates and commissions to show. A fixed
 * seed keeps every run identical.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_MONTHS = 12;
const OPEN_STAGES = [
  DealStage.NEW,
  DealStage.VIEWING,
  DealStage.OFFER,
  DealStage.NEGOTIATION,
  DealStage.CONTRACT,
];
const FIRST_NAMES = [
  'Alicia',
  'Benjamin',
  'Chloe',
  'Darren',
  'Elaine',
  'Farid',
  'Grace',
  'Hafiz',
  'Irene',
  'Joel',
  'Kavya',
  'Lucas',
  'Mei Ling',
  'Nathan',
  'Olivia',
  'Rajesh',
  'Siti',
  'Terence',
  'Vanessa',
  'Zhi Hao',
];
const LAST_NAMES = [
  'Ang',
  'Bala',
  'Chua',
  'Goh',
  'Ho',
  'Ismail',
  'Koh',
  'Lee',
  'Menon',
  'Ong',
  'Quek',
  'Seah',
  'Tay',
  'Wong',
  'Yeo',
];
const DISTRICTS = [
  'Bishan',
  'Bukit Timah',
  'Clementi',
  'Pasir Ris',
  'Punggol',
  'Queenstown',
  'Serangoon',
  'Tampines',
  'Toa Payoh',
  'Woodlands',
];
const SALE_TYPES = [
  PropertyType.CONDO,
  PropertyType.APARTMENT,
  PropertyType.HOUSE,
  PropertyType.TOWNHOUSE,
];
/** The deal's reason, and the text kept on the lost client (clients.md §4). */
const LOST_REASONS: readonly HistoryLoss[] = [
  {
    reason: DealLostReason.CHOSE_OTHER_PROPERTY,
    text: 'Chose another property',
  },
  { reason: DealLostReason.FINANCING, text: 'Financing fell through' },
  { reason: DealLostReason.PRICE, text: 'Price too high' },
  { reason: DealLostReason.UNRESPONSIVE, text: 'Client stopped responding' },
];

export interface HistoryLoss {
  reason: DealLostReason;
  text: string;
}

export interface HistoryAgent {
  index: number;
  joinedMonthsAgo: number;
  /** Months since the agent was suspended; null while active. */
  suspendedMonthsAgo: number | null;
  /** Average deals opened per month. */
  dealsPerMonth: number;
}

export interface HistoryDeal {
  key: string;
  agentIndex: number;
  leadSourceKey: string;
  client: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    intent: ClientIntent;
    status: ClientStatus;
    createdAt: Date;
  };
  property: {
    title: string;
    district: string;
    listingType: ListingType;
    propertyType: PropertyType;
    status: PropertyStatus;
    price: string;
    bedrooms: number;
    createdAt: Date;
  };
  stage: DealStage;
  expectedValue: string;
  finalValue: string | null;
  lost: HistoryLoss | null;
  createdAt: Date;
  stageChangedAt: Date;
  closedAt: Date | null;
}

type Random = () => number;

/** mulberry32: small, fast and deterministic. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: Random, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error('pick: empty list');
  return item;
}

function between(random: Random, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

/** Rounds to a realistic step (S$1,000 for sales, S$100 for rents). */
function price(random: Random, type: ListingType): number {
  return type === ListingType.SALE
    ? between(random, 550, 3200) * 1000
    : between(random, 25, 120) * 100;
}

function closedOutcome(
  random: Random,
  ageDays: number,
  now: Date,
  createdAt: Date,
) {
  const closedAt = new Date(
    createdAt.getTime() + between(random, 12, 55) * DAY_MS,
  );
  if (closedAt > now) return null;
  // Older deals are mostly closed; recent ones are mostly still open.
  const closeChance = ageDays > 60 ? 0.85 : 0.35;
  if (random() > closeChance) return null;
  return { closedAt, won: random() < 0.58 };
}

function buildDeal(
  random: Random,
  agent: HistoryAgent,
  createdAt: Date,
  now: Date,
  seq: number,
): HistoryDeal {
  const listingType = random() < 0.65 ? ListingType.SALE : ListingType.RENT;
  const asking = price(random, listingType);
  const ageDays = (now.getTime() - createdAt.getTime()) / DAY_MS;
  const outcome = closedOutcome(random, ageDays, now, createdAt);
  const stage = outcome
    ? outcome.won
      ? DealStage.WON
      : DealStage.LOST
    : pick(random, OPEN_STAGES);
  const firstName = pick(random, FIRST_NAMES);
  const lastName = pick(random, LAST_NAMES);
  const district = pick(random, DISTRICTS);
  const finalValue = outcome?.won
    ? Math.round(asking * (0.94 + random() * 0.06))
    : null;
  const sold =
    listingType === ListingType.SALE
      ? PropertyStatus.SOLD
      : PropertyStatus.RENTED;
  return {
    key: `history-${agent.index}-${seq}`,
    agentIndex: agent.index,
    leadSourceKey:
      random() < 0.1
        ? 'other'
        : pick(random, [
            'website',
            'referral',
            'walk-in',
            'facebook',
            'propertyguru',
            '99co',
            'instagram',
          ]),
    client: {
      firstName,
      lastName,
      email: `${firstName}.${lastName}.${agent.index}${seq}@example.com`
        .toLowerCase()
        .replace(/\s+/g, ''),
      phone: `+659${String(1000000 + agent.index * 100000 + seq).slice(-7)}`,
      intent:
        listingType === ListingType.SALE ? ClientIntent.BUY : ClientIntent.RENT,
      status: outcome
        ? outcome.won
          ? ClientStatus.CLOSED
          : ClientStatus.LOST
        : ClientStatus.ACTIVE,
      createdAt: new Date(
        createdAt.getTime() - between(random, 1, 10) * DAY_MS,
      ),
    },
    property: {
      title: `${listingType === ListingType.SALE ? 'Sale' : 'Rental'}: ${between(random, 1, 4)}-bed in ${district}`,
      district,
      listingType,
      propertyType:
        listingType === ListingType.SALE
          ? pick(random, SALE_TYPES)
          : PropertyType.CONDO,
      // A deal at CONTRACT holds an accepted offer (deals.md §4).
      status: outcome?.won
        ? sold
        : stage === DealStage.CONTRACT
          ? PropertyStatus.UNDER_OFFER
          : PropertyStatus.AVAILABLE,
      price: asking.toFixed(2),
      bedrooms: between(random, 1, 4),
      createdAt: new Date(
        createdAt.getTime() - between(random, 10, 30) * DAY_MS,
      ),
    },
    stage,
    expectedValue: asking.toFixed(2),
    finalValue: finalValue === null ? null : finalValue.toFixed(2),
    lost: outcome && !outcome.won ? pick(random, LOST_REASONS) : null,
    createdAt,
    stageChangedAt:
      outcome?.closedAt ??
      new Date(
        Math.min(
          now.getTime(),
          createdAt.getTime() + between(random, 2, 20) * DAY_MS,
        ),
      ),
    closedAt: outcome?.closedAt ?? null,
  };
}

/** Deals opened by each agent in each of the last 12 months of their tenure. */
export function generateHistory(
  agents: HistoryAgent[],
  now: Date,
  seed = 20261126,
): HistoryDeal[] {
  const random = createRandom(seed);
  const deals: HistoryDeal[] = [];
  for (const agent of agents) {
    let seq = 0;
    const firstMonth = Math.min(HISTORY_MONTHS, agent.joinedMonthsAgo);
    const lastMonth = agent.suspendedMonthsAgo ?? 0;
    for (let monthsAgo = firstMonth; monthsAgo >= lastMonth; monthsAgo--) {
      const count = between(
        random,
        Math.max(0, agent.dealsPerMonth - 1),
        agent.dealsPerMonth + 1,
      );
      for (let i = 0; i < count; i++) {
        const daysAgo = monthsAgo * 30 + between(random, 0, 29);
        const createdAt = new Date(now.getTime() - daysAgo * DAY_MS);
        if (createdAt > now) continue;
        deals.push(buildDeal(random, agent, createdAt, now, seq++));
      }
    }
  }
  return deals;
}
