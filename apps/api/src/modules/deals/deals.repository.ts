import { Injectable } from '@nestjs/common';
import {
  CommissionBasis,
  ContractStatus,
  DealStage,
  OfferStatus,
  Prisma,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import type { DealFacts } from './deal-stage.machine.js';
import type {
  DealCore,
  DealDetailParts,
  DealFilters,
  DealListQuery,
  DealRow,
  NewDeal,
  StageChange,
  StageTotalRow,
} from './deals.types.js';

const COLUMNS = Prisma.sql`
  d.id, d.stage, d."dealType", d."expectedValue"::text AS "expectedValue",
  d."finalValue"::text AS "finalValue", d.currency, d.version,
  d."lostReason", d."lostNote", d."lostAtStage", d."stageChangedAt",
  d."closedAt", d."createdAt",
  d."agentId" AS "agentProfileId", au.id AS "agentId",
  au."firstName" AS "agentFirstName", au."lastName" AS "agentLastName",
  c.id AS "clientId", c."firstName" AS "clientFirstName",
  c."lastName" AS "clientLastName", c.email AS "clientEmail",
  c.phone AS "clientPhone", c.status AS "clientStatus",
  p.id AS "propertyId", p.title AS "propertyTitle",
  p.district AS "propertyDistrict", p.status AS "propertyStatus",
  p."agentId" AS "propertyAgentProfileId",
  (SELECT t.title FROM tasks t
    WHERE t."dealId" = d.id AND t.status IN ('TODO', 'IN_PROGRESS')
    ORDER BY t."dueAt" ASC NULLS LAST, t."createdAt" ASC
    LIMIT 1) AS "nextStep",
  (SELECT count(*)::int FROM offers o WHERE o."dealId" = d.id) AS "offerCount",
  EXISTS (SELECT 1 FROM offers o WHERE o."dealId" = d.id
          AND o.status IN ('COUNTERED', 'PENDING')) AS "hasCounterOrPending",
  EXISTS (SELECT 1 FROM offers o WHERE o."dealId" = d.id
          AND o.status = 'ACCEPTED') AS "hasAcceptedOffer",
  (SELECT k.status FROM contracts k WHERE k."dealId" = d.id) AS "contractStatus"`;

const FROM = Prisma.sql`
  FROM deals d
  JOIN agent_profiles a ON a.id = d."agentId"
  JOIN users au ON au.id = a."userId"
  JOIN clients c ON c.id = d."clientId"
  JOIN properties p ON p.id = d."propertyId"`;

const SELECT_CORE = Prisma.sql`
  SELECT id, stage, version, "agentId" AS "agentProfileId", "clientId",
         "propertyId", "dealType", "lostAtStage", currency
  FROM deals`;

/** The value a deal is worth: the final value once won, else expected. */
const VALUE = Prisma.sql`coalesce(d."finalValue", d."expectedValue")`;

/**
 * Deals the scope may read (deals.md §1): an admin reads all; an agent reads
 * their own, and others' deals on their listings (read only, redacted).
 */
function readable(scope: RecordScope): Prisma.Sql {
  if (scope.kind === 'agency') return Prisma.sql`TRUE`;
  const me = scope.agentProfileId;
  return Prisma.sql`(d."agentId" = ${me}::uuid OR p."agentId" = ${me}::uuid)`;
}

/** The board and list: "mine" or "on my listings" for agents, all for admins. */
function inView(filters: DealFilters): Prisma.Sql {
  const { scope } = filters;
  if (scope.kind === 'agency') return Prisma.sql`TRUE`;
  const me = scope.agentProfileId;
  return filters.view === 'listings'
    ? Prisma.sql`(p."agentId" = ${me}::uuid AND d."agentId" <> ${me}::uuid)`
    : Prisma.sql`d."agentId" = ${me}::uuid`;
}

function conditions(filters: DealFilters): Prisma.Sql {
  const list = [Prisma.sql`d."deletedAt" IS NULL`, inView(filters)];
  if (filters.stage) {
    list.push(Prisma.sql`d.stage = ${filters.stage}::"DealStage"`);
  }
  if (filters.dealType) {
    list.push(Prisma.sql`d."dealType" = ${filters.dealType}::"ListingType"`);
  }
  if (filters.propertyId) {
    list.push(Prisma.sql`d."propertyId" = ${filters.propertyId}::uuid`);
  }
  if (filters.clientId) {
    list.push(Prisma.sql`d."clientId" = ${filters.clientId}::uuid`);
  }
  if (filters.minValue) {
    list.push(Prisma.sql`${VALUE} >= ${filters.minValue}::numeric`);
  }
  if (filters.maxValue) {
    list.push(Prisma.sql`${VALUE} <= ${filters.maxValue}::numeric`);
  }
  if (filters.from) list.push(Prisma.sql`d."createdAt" >= ${filters.from}`);
  if (filters.to) list.push(Prisma.sql`d."createdAt" < ${filters.to}`);
  if (filters.scope.kind === 'agency' && filters.agentId) {
    list.push(Prisma.sql`a."userId" = ${filters.agentId}::uuid`);
  }
  if (filters.search) {
    const pattern = containsPattern(filters.search);
    list.push(
      Prisma.sql`(lower(c."firstName" || ' ' || c."lastName") LIKE ${pattern}
                  OR lower(p.title) LIKE ${pattern})`,
    );
  }
  return Prisma.join(list, ' AND ');
}

/** One open deal per client + listing (partial unique index). */
export function isOpenDealClash(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class DealsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest stage change first. Uses deals (agentId, stage, closedAt). */
  async list(
    query: DealListQuery,
  ): Promise<{ rows: DealRow[]; total: number }> {
    const where = conditions(query);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<DealRow[]>`
        SELECT ${COLUMNS} ${FROM}
        WHERE ${where}
        ORDER BY d."stageChangedAt" DESC, d.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** Count and total per stage, over every deal in the filters. */
  stageTotals(
    filters: DealFilters,
    currency: string,
  ): Promise<StageTotalRow[]> {
    return this.prisma.$queryRaw<StageTotalRow[]>`
      SELECT d.stage, count(*)::int AS count,
             coalesce(sum(${VALUE}) FILTER (WHERE d.currency = ${currency}), 0)::text AS total
      ${FROM}
      WHERE ${conditions(filters)}
      GROUP BY d.stage`;
  }

  /** The first `perStage` deals of each stage, newest stage change first. */
  boardCards(filters: DealFilters, perStage: number): Promise<DealRow[]> {
    return this.prisma.$queryRaw<DealRow[]>`
      SELECT * FROM (
        SELECT ${COLUMNS},
               row_number() OVER (
                 PARTITION BY d.stage ORDER BY d."stageChangedAt" DESC, d.id
               ) AS rank
        ${FROM}
        WHERE ${conditions(filters)}
      ) ranked
      WHERE ranked.rank <= ${perStage}
      ORDER BY ranked."stageChangedAt" DESC, ranked.id`;
  }

  async findReadable(id: string, scope: RecordScope): Promise<DealRow | null> {
    const rows = await this.prisma.$queryRaw<DealRow[]>`
      SELECT ${COLUMNS} ${FROM}
      WHERE d.id = ${id}::uuid AND d."deletedAt" IS NULL AND ${readable(scope)}`;
    return rows[0] ?? null;
  }

  async findById(id: string, db: DbClient): Promise<DealRow> {
    const rows = await db.$queryRaw<DealRow[]>`
      SELECT ${COLUMNS} ${FROM} WHERE d.id = ${id}::uuid`;
    const row = rows[0];
    if (!row) throw new Error(`Deal ${id} vanished inside its transaction`);
    return row;
  }

  /** The agent's own live deal, unlocked (to learn its property first). */
  async findOwnCore(
    id: string,
    agentProfileId: string,
  ): Promise<DealCore | null> {
    const rows = await this.prisma.$queryRaw<DealCore[]>`
      ${SELECT_CORE}
      WHERE id = ${id}::uuid AND "agentId" = ${agentProfileId}::uuid
        AND "deletedAt" IS NULL`;
    return rows[0] ?? null;
  }

  /** Locks the deal until the transaction ends. */
  async lock(id: string, db: DbClient): Promise<DealCore> {
    const rows = await db.$queryRaw<DealCore[]>`
      ${SELECT_CORE} WHERE id = ${id}::uuid FOR UPDATE`;
    const row = rows[0];
    if (!row) throw new Error(`Deal ${id} vanished inside its transaction`);
    return row;
  }

  /** The open deal of this client on this listing (at most one, by index). */
  async findOpenId(
    clientId: string,
    propertyId: string,
    db: DbClient,
  ): Promise<string | null> {
    const deal = await db.deal.findFirst({
      where: {
        clientId,
        propertyId,
        deletedAt: null,
        stage: { notIn: [DealStage.WON, DealStage.LOST] },
      },
      select: { id: true },
    });
    return deal?.id ?? null;
  }

  /** Other open deals on the listing (closed when one is won), locked. */
  async lockOtherOpen(
    propertyId: string,
    exceptDealId: string,
    db: DbClient,
  ): Promise<DealCore[]> {
    return db.$queryRaw<DealCore[]>`
      ${SELECT_CORE}
      WHERE "propertyId" = ${propertyId}::uuid AND id <> ${exceptDealId}::uuid
        AND "deletedAt" IS NULL AND stage NOT IN ('WON', 'LOST')
      ORDER BY id
      FOR UPDATE`;
  }

  /** Throws Prisma P2002 when an open deal already exists (partial index). */
  async create(
    deal: NewDeal,
    changedById: string,
    db: DbClient,
  ): Promise<string> {
    const { id } = await db.deal.create({
      data: {
        ...deal,
        stageHistory: {
          create: { fromStage: null, toStage: deal.stage, changedById },
        },
      },
      select: { id: true },
    });
    return id;
  }

  /** Moves the stage, bumps the version and writes the history row. */
  async changeStage(
    id: string,
    change: StageChange,
    db: DbClient,
  ): Promise<void> {
    const now = new Date();
    await db.deal.update({
      where: { id },
      data: {
        stage: change.stage,
        stageChangedAt: now,
        version: { increment: 1 },
        ...(change.lostReason !== undefined && {
          lostReason: change.lostReason,
        }),
        ...(change.lostNote !== undefined && { lostNote: change.lostNote }),
        ...(change.lostAtStage !== undefined && {
          lostAtStage: change.lostAtStage,
        }),
        ...(change.closedAt !== undefined && { closedAt: change.closedAt }),
        ...(change.finalValue !== undefined && {
          finalValue: change.finalValue,
        }),
      },
    });
    await db.dealStageHistory.create({
      data: {
        dealId: id,
        fromStage: change.from,
        toStage: change.stage,
        changedById: change.changedById,
        note: change.note,
        changedAt: now,
      },
    });
  }

  async setExpectedValue(
    id: string,
    expectedValue: string,
    db: DbClient,
  ): Promise<void> {
    await db.deal.update({
      where: { id },
      data: { expectedValue, version: { increment: 1 } },
    });
  }

  /** Uses viewings (clientId, scheduledAt). Cancelled viewings do not count. */
  async hasViewing(
    clientId: string,
    propertyId: string,
    db: DbClient,
  ): Promise<boolean> {
    const found = await db.viewing.findFirst({
      where: {
        clientId,
        propertyId,
        status: { not: ViewingStatus.CANCELLED },
      },
      select: { id: true },
    });
    return found !== null;
  }

  /** Links the client's viewings of the listing that have no deal yet. */
  async linkViewings(
    dealId: string,
    clientId: string,
    propertyId: string,
    db: DbClient,
  ): Promise<void> {
    await db.viewing.updateMany({
      where: { clientId, propertyId, dealId: null },
      data: { dealId },
    });
  }

  async linkViewing(viewingId: string, dealId: string, db: DbClient) {
    await db.viewing.update({ where: { id: viewingId }, data: { dealId } });
  }

  /** What the forward requirements need (deals.md §3). */
  async facts(dealId: string, db: DbClient): Promise<DealFacts> {
    const groups = await db.offer.groupBy({
      by: ['status'],
      where: { dealId },
      _count: { _all: true },
    });
    const count = (status: OfferStatus) =>
      groups.find((group) => group.status === status)?._count._all ?? 0;
    return {
      offerCount: groups.reduce((sum, group) => sum + group._count._all, 0),
      hasCounterOrPending:
        count(OfferStatus.COUNTERED) + count(OfferStatus.PENDING) > 0,
      hasAcceptedOffer: count(OfferStatus.ACCEPTED) > 0,
    };
  }

  /** Withdraws the deal's accepted offer with the note; true when one was. */
  async withdrawAcceptedOffer(
    dealId: string,
    note: string,
    db: DbClient,
  ): Promise<boolean> {
    const { count } = await db.offer.updateMany({
      where: { dealId, status: OfferStatus.ACCEPTED },
      data: { status: OfferStatus.WITHDRAWN, note, respondedAt: new Date() },
    });
    return count > 0;
  }

  /** True when another live deal on the listing has an accepted offer. */
  async otherHasAcceptedOffer(
    propertyId: string,
    exceptDealId: string,
    db: DbClient,
  ): Promise<boolean> {
    const found = await db.offer.findFirst({
      where: {
        status: OfferStatus.ACCEPTED,
        deal: {
          propertyId,
          id: { not: exceptDealId },
          deletedAt: null,
          stage: { not: DealStage.LOST },
        },
      },
      select: { id: true },
    });
    return found !== null;
  }

  /** Open deals of the client other than this one (closing the client). */
  async clientHasOtherOpenDeals(
    clientId: string,
    exceptDealId: string,
    db: DbClient,
  ): Promise<boolean> {
    const found = await db.deal.findFirst({
      where: {
        clientId,
        id: { not: exceptDealId },
        deletedAt: null,
        stage: { notIn: [DealStage.WON, DealStage.LOST] },
      },
      select: { id: true },
    });
    return found !== null;
  }

  /** The agent's current rates (percents, decimal strings), or null each. */
  async agentCommissionRates(
    agentProfileId: string,
    db: DbClient,
  ): Promise<{ sale: string | null; rental: string | null }> {
    const agent = await db.agentProfile.findUniqueOrThrow({
      where: { id: agentProfileId },
      select: { saleCommissionRate: true, rentalCommissionRate: true },
    });
    return {
      sale: agent.saleCommissionRate?.toFixed(2) ?? null,
      rental: agent.rentalCommissionRate?.toFixed(2) ?? null,
    };
  }

  async createCommission(
    commission: {
      dealId: string;
      agentId: string;
      amount: string;
      currency: string;
      rate: string;
      basis: CommissionBasis;
      wonAt: Date;
    },
    db: DbClient,
  ): Promise<string> {
    const { id } = await db.commission.create({
      data: commission,
      select: { id: true },
    });
    return id;
  }

  findContract(
    dealId: string,
    db: DbClient,
  ): Promise<{ id: string; status: ContractStatus } | null> {
    return db.contract.findUnique({
      where: { dealId },
      select: { id: true, status: true },
    });
  }

  /** Deletes a draft contract; its PDF record (if any) is soft-deleted. */
  async deleteContract(id: string, db: DbClient): Promise<void> {
    const contract = await db.contract.delete({
      where: { id },
      select: { documentId: true },
    });
    if (contract.documentId) {
      await db.document.update({
        where: { id: contract.documentId },
        data: { deletedAt: new Date() },
      });
    }
  }

  /** Viewings, offers, contract, commission and history for the detail. */
  async detailParts(deal: DealRow): Promise<DealDetailParts> {
    const [viewings, offers, contract, commission, history] = await Promise.all(
      [
        this.prisma.viewing.findMany({
          where: { clientId: deal.clientId, propertyId: deal.propertyId },
          orderBy: { scheduledAt: 'desc' },
          select: {
            id: true,
            scheduledAt: true,
            status: true,
            feedback: true,
            rating: true,
          },
        }),
        this.prisma.offer.findMany({
          where: { dealId: deal.id },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        }),
        this.prisma.contract.findUnique({
          where: { dealId: deal.id },
          include: {
            document: {
              select: {
                fileName: true,
                sizeBytes: true,
                createdAt: true,
                deletedAt: true,
              },
            },
          },
        }),
        this.prisma.commission.findUnique({ where: { dealId: deal.id } }),
        this.prisma.$queryRaw<DealDetailParts['history']>`
          SELECT h.id, h."fromStage", h."toStage", h.note, h."changedAt",
                 u.id AS "changedById", u."firstName" AS "changedByFirstName",
                 u."lastName" AS "changedByLastName"
          FROM deal_stage_history h
          LEFT JOIN users u ON u.id = h."changedById"
          WHERE h."dealId" = ${deal.id}::uuid
          ORDER BY h."changedAt" DESC, h.id DESC`,
      ],
    );
    return {
      viewings,
      offers: offers.map((offer) => ({
        id: offer.id,
        parentOfferId: offer.parentOfferId,
        madeBy: offer.madeBy,
        amount: offer.amount.toFixed(2),
        currency: offer.currency,
        status: offer.status,
        conditions: offer.conditions,
        note: offer.note,
        expiresAt: offer.expiresAt,
        respondedAt: offer.respondedAt,
        createdAt: offer.createdAt,
      })),
      contract: contract && {
        id: contract.id,
        type: contract.type,
        status: contract.status,
        price: contract.price.toFixed(2),
        currency: contract.currency,
        startDate: contract.startDate,
        endDate: contract.endDate,
        signedAt: contract.signedAt,
        deposit: contract.deposit?.toFixed(2) ?? null,
        terms: contract.terms,
        terminationReason: contract.terminationReason,
        document:
          contract.document && !contract.document.deletedAt
            ? {
                fileName: contract.document.fileName,
                sizeBytes: contract.document.sizeBytes,
                uploadedAt: contract.document.createdAt,
              }
            : null,
      },
      commission: commission && {
        id: commission.id,
        amount: commission.amount.toFixed(2),
        currency: commission.currency,
        rate: commission.rate?.toFixed(2) ?? null,
        basis: commission.basis,
        status: commission.status,
      },
      history,
    };
  }
}
