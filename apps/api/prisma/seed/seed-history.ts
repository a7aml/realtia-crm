import {
  CommissionBasis,
  CommissionCancelReason,
  CommissionStatus,
  DealStage,
  ListingType,
  OwnerType,
  Prisma,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import { AGENTS } from './agent-data.js';
import {
  DEMO_CITY,
  DEMO_COUNTRY,
  DEMO_CURRENCY,
  daysFromNow,
  requireId,
} from './helpers.js';
import { generateHistory, type HistoryDeal } from './history-data.js';
import { generateHistoryViewings } from './history-viewings.js';
import { createPipelineRecords } from './seed-history-pipeline.js';
import type { Db, SeedRefs, SeededAgent } from './types.js';
import { demoImages } from './demo-images.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const PAID_AFTER_DAYS = 60;
const APPROVED_AFTER_DAYS = 21;
const SUSPENDED_MONTHS_AGO = 1;
/** Average deals opened per month, by agent (top performers first). */
const DEALS_PER_MONTH = [3, 2, 2, 3, 2, 1];

function agentAt(refs: SeedRefs, index: number): SeededAgent {
  const agent = refs.users.agents[index];
  if (!agent) throw new Error(`No seeded agent at index ${index}`);
  return agent;
}

async function createOwners(db: Db, refs: SeedRefs): Promise<string[]> {
  const owners = await db.owner.createManyAndReturn({
    data: refs.users.agents.map((agent, index) => ({
      type: OwnerType.BOTH,
      firstName: 'Portfolio',
      lastName: `Owner ${index + 1}`,
      email: `portfolio.owner${index + 1}@example.com`,
      assignedAgentId: agent.profileId,
      createdAt: daysFromNow(-400),
    })),
    select: { id: true, email: true },
  });
  return refs.users.agents.map((_, index) => {
    const owner = owners.find(
      ({ email }) => email === `portfolio.owner${index + 1}@example.com`,
    );
    if (!owner) throw new Error('History owner missing');
    return owner.id;
  });
}

async function createProperties(
  db: Db,
  refs: SeedRefs,
  deals: HistoryDeal[],
  ownerIds: string[],
) {
  const rows = await db.property.createManyAndReturn({
    data: deals.map((deal, index) => ({
      ...deal.property,
      ownerId: ownerIds[deal.agentIndex] ?? '',
      agentId: agentAt(refs, deal.agentIndex).profileId,
      currency: DEMO_CURRENCY,
      addressLine: `${deal.key} ${200 + index} ${deal.property.district} Avenue`,
      city: DEMO_CITY,
      country: DEMO_COUNTRY,
      publishedAt: deal.property.createdAt,
    })),
    select: { id: true, addressLine: true },
  });
  // One cover photo each, so every published listing meets the publish rules.
  await db.propertyImage.createMany({
    data: rows.flatMap(({ id }, index) =>
      demoImages(`history-${index + 1}`, index, 1).map((image) => ({
        ...image,
        propertyId: id,
      })),
    ),
  });
  return new Map(
    rows.map(({ id, addressLine }) => [addressLine.split(' ')[0] ?? '', id]),
  );
}

async function createClients(db: Db, refs: SeedRefs, deals: HistoryDeal[]) {
  const rows = await db.client.createManyAndReturn({
    data: deals.map((deal) => ({
      ...deal.client,
      // A lost client carries the reason of the deal it lost (clients.md §4).
      lostReason: deal.lost?.text ?? null,
      assignedAgentId: agentAt(refs, deal.agentIndex).profileId,
      leadSourceId: requireId(refs.leadSourceIds, deal.leadSourceKey),
    })),
    select: { id: true, email: true },
  });
  return new Map(rows.map(({ id, email }) => [email ?? '', id]));
}

function commissionStatus(closedAt: Date, now: Date): CommissionStatus {
  const ageDays = (now.getTime() - closedAt.getTime()) / DAY_MS;
  if (ageDays > PAID_AFTER_DAYS) return CommissionStatus.PAID;
  if (ageDays > APPROVED_AFTER_DAYS) return CommissionStatus.APPROVED;
  return CommissionStatus.PENDING;
}

/** Every 11th won deal fell through after it was won (commissions.md §4). */
const CANCEL_EVERY = 11;
/** Every 7th commission was adjusted once (commissions.md §4). */
const ADJUST_EVERY = 7;

/**
 * One commission per won deal (commissions.md §2): the agent's sale or
 * rental rate by the deal type, its basis and won date; older ones are
 * approved or paid (with a reference), a few cancelled, some adjusted.
 */
async function createCommissions(
  db: Db,
  refs: SeedRefs,
  deals: HistoryDeal[],
  dealIds: Map<string, string>,
  now: Date,
) {
  const won = deals.filter(
    (deal) => deal.stage === DealStage.WON && deal.finalValue && deal.closedAt,
  );
  const adminId = refs.users.adminId;
  const created = await db.commission.createManyAndReturn({
    data: won.map((deal, index) => {
      const closedAt = deal.closedAt ?? now;
      const agent = AGENTS[deal.agentIndex];
      const isSale = deal.property.listingType === ListingType.SALE;
      const rate = new Prisma.Decimal(
        (isSale ? agent?.saleCommissionRate : agent?.rentalCommissionRate) ??
          '0',
      );
      const status =
        index % CANCEL_EVERY === CANCEL_EVERY - 1
          ? CommissionStatus.CANCELLED
          : commissionStatus(closedAt, now);
      const approved =
        status === CommissionStatus.APPROVED ||
        status === CommissionStatus.PAID;
      const paid = status === CommissionStatus.PAID;
      const paidAt = new Date(closedAt.getTime() + 45 * DAY_MS);
      return {
        dealId: requireId(dealIds, deal.key),
        agentId: agentAt(refs, deal.agentIndex).profileId,
        amount: new Prisma.Decimal(deal.finalValue ?? '0')
          .mul(rate)
          .div(100)
          .toDecimalPlaces(2),
        currency: DEMO_CURRENCY,
        rate,
        basis: isSale ? CommissionBasis.SALE : CommissionBasis.RENTAL,
        status,
        wonAt: closedAt,
        approvedAt: approved
          ? new Date(closedAt.getTime() + 20 * DAY_MS)
          : null,
        approvedById: approved ? adminId : null,
        paidAt: paid ? paidAt : null,
        paidById: paid ? adminId : null,
        paymentReference: paid
          ? `PAY-${paidAt.toISOString().slice(0, 7)}-${String(index + 1).padStart(3, '0')}`
          : null,
        cancelledAt:
          status === CommissionStatus.CANCELLED
            ? new Date(closedAt.getTime() + 10 * DAY_MS)
            : null,
        cancelReason:
          status === CommissionStatus.CANCELLED
            ? CommissionCancelReason.DEAL_FELL_THROUGH
            : null,
        createdAt: closedAt,
      };
    }),
    select: { id: true, amount: true, status: true, createdAt: true },
  });
  // A goodwill reduction on some commissions not yet paid out or cancelled.
  const adjusted = created.filter(
    (commission, index) =>
      index % ADJUST_EVERY === 0 &&
      commission.status !== CommissionStatus.CANCELLED,
  );
  for (const commission of adjusted) {
    const newAmount = commission.amount.mul(0.9).toDecimalPlaces(2);
    await db.commissionAdjustment.create({
      data: {
        commissionId: commission.id,
        oldAmount: commission.amount,
        newAmount,
        reason: 'Fee discount agreed with the client.',
        adjustedById: adminId,
        adjustedAt: new Date(commission.createdAt.getTime() + 5 * DAY_MS),
      },
    });
    await db.commission.update({
      where: { id: commission.id },
      data: { amount: newAmount },
    });
  }
}

/** What the admin did to agent accounts, as the admin UI would have logged it. */
async function createAuditLogs(db: Db, refs: SeedRefs) {
  const snapshot = (index: number, status: UserStatus = UserStatus.ACTIVE) => {
    const agent = AGENTS[index];
    if (!agent) throw new Error(`No agent data at index ${index}`);
    const {
      email,
      firstName,
      lastName,
      phone,
      licenseNumber,
      saleCommissionRate,
      rentalCommissionRate,
    } = agent;
    return {
      email,
      firstName,
      lastName,
      phone,
      licenseNumber,
      saleCommissionRate,
      rentalCommissionRate,
      status,
    };
  };
  const entry = (
    index: number,
    action: string,
    daysAgo: number,
    before: object | null,
    after: object | null,
  ) => ({
    actorId: refs.users.adminId,
    action,
    entityType: 'User',
    entityId: agentAt(refs, index).userId,
    changes: { before, after } as Prisma.InputJsonValue,
    requestId: `seed-${action}-${index}`,
    createdAt: daysFromNow(-daysAgo),
  });
  const created = AGENTS.map((agent, index) =>
    entry(
      index,
      'agent.created',
      agent.joinedMonthsAgo * 30,
      null,
      snapshot(index),
    ),
  );
  await db.auditLog.createMany({
    data: [
      ...created,
      entry(
        1,
        'agent.updated',
        120,
        { ...snapshot(1), saleCommissionRate: '1.50' },
        snapshot(1),
      ),
      entry(4, 'agent.password_reset', 40, null, null),
      entry(
        5,
        'agent.suspended',
        SUSPENDED_MONTHS_AGO * 30,
        snapshot(5),
        snapshot(5, UserStatus.SUSPENDED),
      ),
      entry(
        3,
        'agent.updated',
        6,
        { ...snapshot(3), phone: '+6591234599' },
        snapshot(3),
      ),
    ],
  });
}

/**
 * Twelve months of deals per agent, with clients, listings, viewings and
 * commissions.
 */
export async function seedHistory(
  db: Db,
  refs: SeedRefs,
  now = new Date(),
): Promise<void> {
  const deals = generateHistory(
    AGENTS.map((agent, index) => ({
      index,
      joinedMonthsAgo: agent.joinedMonthsAgo,
      suspendedMonthsAgo:
        agent.status === UserStatus.SUSPENDED ? SUSPENDED_MONTHS_AGO : null,
      dealsPerMonth: DEALS_PER_MONTH[index] ?? 1,
    })),
    now,
  );
  const ownerIds = await createOwners(db, refs);
  const propertyIds = await createProperties(db, refs, deals, ownerIds);
  const clientIds = await createClients(db, refs, deals);
  const created = await db.deal.createManyAndReturn({
    data: deals.map((deal) => ({
      clientId: requireId(clientIds, deal.client.email),
      propertyId: requireId(propertyIds, deal.key),
      agentId: agentAt(refs, deal.agentIndex).profileId,
      dealType: deal.property.listingType,
      stage: deal.stage,
      expectedValue: deal.expectedValue,
      finalValue: deal.finalValue,
      currency: DEMO_CURRENCY,
      lostReason: deal.lost?.reason ?? null,
      // History deals were lost after the viewings stage.
      lostAtStage: deal.lost ? DealStage.VIEWING : null,
      stageChangedAt: deal.stageChangedAt,
      closedAt: deal.closedAt,
      createdAt: deal.createdAt,
    })),
    select: { id: true, clientId: true },
  });
  const keyByClient = new Map(
    deals.map((deal) => [requireId(clientIds, deal.client.email), deal.key]),
  );
  const dealIds = new Map(
    created.map(({ id, clientId }) => [keyByClient.get(clientId) ?? '', id]),
  );
  await createPipelineRecords(db, deals, dealIds, now);
  const dealsByKey = new Map(deals.map((deal) => [deal.key, deal]));
  await db.viewing.createMany({
    data: generateHistoryViewings(deals, now).map((viewing) => {
      const deal = dealsByKey.get(viewing.dealKey);
      if (!deal) throw new Error(`History deal missing: ${viewing.dealKey}`);
      return {
        propertyId: requireId(propertyIds, deal.key),
        clientId: requireId(clientIds, deal.client.email),
        agentId: agentAt(refs, deal.agentIndex).profileId,
        dealId: requireId(dealIds, deal.key),
        scheduledAt: viewing.scheduledAt,
        status: viewing.status,
        rating: viewing.rating,
        feedback: viewing.feedback,
        cancelReason: viewing.cancelReason,
        createdAt: new Date(viewing.scheduledAt.getTime() - 3 * DAY_MS),
      };
    }),
  });
  await createCommissions(db, refs, deals, dealIds, now);
  await createAuditLogs(db, refs);
}
