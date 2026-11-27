import { Injectable } from '@nestjs/common';
import { OfferStatus, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { NewOffer, OfferRow } from './offers.types.js';

const SELECT_ROW = Prisma.sql`
  SELECT id, "dealId", "parentOfferId", "madeBy", amount::text AS amount,
         currency, status, conditions, "expiresAt", "respondedAt"
  FROM offers`;

/** One PENDING or one ACCEPTED offer per deal (partial unique indexes). */
export function isOfferClash(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class OffersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The offer of this deal, locked until the transaction ends. */
  async lock(
    id: string,
    dealId: string,
    db: DbClient,
  ): Promise<OfferRow | null> {
    const rows = await db.$queryRaw<OfferRow[]>`
      ${SELECT_ROW}
      WHERE id = ${id}::uuid AND "dealId" = ${dealId}::uuid
      FOR UPDATE`;
    return rows[0] ?? null;
  }

  async findById(id: string, db: DbClient): Promise<OfferRow> {
    const rows = await db.$queryRaw<OfferRow[]>`
      ${SELECT_ROW} WHERE id = ${id}::uuid`;
    const row = rows[0];
    if (!row) throw new Error(`Offer ${id} vanished inside its transaction`);
    return row;
  }

  /** Uses offers (dealId, status). */
  async state(
    dealId: string,
    db: DbClient,
  ): Promise<{ hasPending: boolean; hasAccepted: boolean }> {
    const groups = await db.offer.groupBy({
      by: ['status'],
      where: {
        dealId,
        status: { in: [OfferStatus.PENDING, OfferStatus.ACCEPTED] },
      },
      _count: { _all: true },
    });
    const has = (status: OfferStatus) =>
      groups.some((group) => group.status === status);
    return {
      hasPending: has(OfferStatus.PENDING),
      hasAccepted: has(OfferStatus.ACCEPTED),
    };
  }

  /** Throws Prisma P2002 when the deal already has a pending offer. */
  async create(offer: NewOffer, db: DbClient): Promise<string> {
    const { id } = await db.offer.create({
      data: { ...offer, status: OfferStatus.PENDING },
      select: { id: true },
    });
    return id;
  }

  async setStatus(
    id: string,
    status: OfferStatus,
    respondedAt: Date,
    db: DbClient,
  ): Promise<void> {
    await db.offer.update({ where: { id }, data: { status, respondedAt } });
  }
}
