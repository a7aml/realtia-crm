import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { DealStage, Prisma } from '../../src/generated/prisma/client.js';
import {
  ACCEPTED_PRICE_PERCENT,
  EXTRAS_BY_STAGE,
  type DealContext,
  percentOf,
} from './deal-extras.js';
import { DEAL_PLANS, type DealPlan, stagePathTo } from './deal-plans.js';
import { DEMO_CURRENCY, daysFromNow, requireId } from './helpers.js';
import { PROPERTIES } from './property-data.js';
import type { Db, SeedRefs } from './types.js';

/** Days between two stage changes in the seeded history. */
const DAYS_PER_STAGE = 6;
const CLOSED_STAGES = new Set<DealStage>([DealStage.WON, DealStage.LOST]);

type DealRefs = Pick<SeedRefs, 'users' | 'properties' | 'clientIds'>;

function askingPrice(propertyKey: string): Prisma.Decimal {
  const property = PROPERTIES.find(({ key }) => key === propertyKey);
  if (!property) {
    throw new Error(`Unknown property "${propertyKey}"`);
  }
  return new Prisma.Decimal(property.price);
}

function resolveDeal(
  plan: DealPlan,
  refs: DealRefs,
): Omit<DealContext, 'dealId'> {
  const property = refs.properties.get(plan.propertyKey);
  const agent = refs.users.agents.find(
    ({ profileId }) => profileId === property?.agentProfileId,
  );
  if (!property || !agent) {
    throw new Error(`Deal plan "${plan.stage}" references unknown data`);
  }
  return {
    clientId: requireId(refs.clientIds, plan.clientKey),
    propertyId: property.id,
    agentProfileId: property.agentProfileId,
    agentUserId: agent.userId,
    price: askingPrice(plan.propertyKey),
  };
}

interface StageChange {
  fromStage: DealStage | null;
  toStage: DealStage;
  changedById: string;
  changedAt: Date;
}

/** One history row per stage the deal passed through, oldest first. */
function buildStageHistory(
  stage: DealStage,
  changedById: string,
): StageChange[] {
  const path = stagePathTo(stage);
  const firstDay = -path.length * DAYS_PER_STAGE;
  return path.map((toStage, index) => ({
    fromStage: path[index - 1] ?? null,
    toStage,
    changedById,
    changedAt: daysFromNow(firstDay + index * DAYS_PER_STAGE),
  }));
}

async function createDeal(
  db: Db,
  plan: DealPlan,
  context: Omit<DealContext, 'dealId'>,
) {
  const history = buildStageHistory(plan.stage, context.agentUserId);
  const openedAt = history[0]?.changedAt ?? new Date();
  const lastChangeAt = history[history.length - 1]?.changedAt ?? openedAt;
  const isWon = plan.stage === DealStage.WON;
  return db.deal.create({
    data: {
      clientId: context.clientId,
      propertyId: context.propertyId,
      agentId: context.agentProfileId,
      dealType: plan.dealType,
      stage: plan.stage,
      expectedValue: context.price,
      finalValue: isWon
        ? percentOf(context.price, ACCEPTED_PRICE_PERCENT)
        : null,
      currency: DEMO_CURRENCY,
      lostReason: plan.lostReason ?? null,
      lostNote: plan.lostNote ?? null,
      // The plans' lost deals stop after the viewing (LOST_PATH).
      lostAtStage: plan.stage === DealStage.LOST ? DealStage.VIEWING : null,
      stageChangedAt: lastChangeAt,
      closedAt: CLOSED_STAGES.has(plan.stage) ? lastChangeAt : null,
      createdAt: openedAt,
      stageHistory: { create: history },
    },
    select: { id: true },
  });
}

/**
 * One deal per stage. Each deal, its stage history and its stage records are
 * written in one transaction, as stage changes must be (database rules §4).
 */
export async function seedDeals(
  prisma: PrismaClient,
  refs: DealRefs,
): Promise<string[]> {
  const dealIds: string[] = [];
  for (const plan of DEAL_PLANS) {
    const context = resolveDeal(plan, refs);
    const dealId = await prisma.$transaction(async (tx) => {
      const deal = await createDeal(tx, plan, context);
      for (const addExtra of EXTRAS_BY_STAGE[plan.stage]) {
        await addExtra(tx, { ...context, dealId: deal.id });
      }
      return deal.id;
    });
    dealIds.push(dealId);
  }
  return dealIds;
}
