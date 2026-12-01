import { Injectable } from '@nestjs/common';
import {
  ContractStatus,
  DocumentType,
  OfferStatus,
  Prisma,
} from '../../generated/prisma/client.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type {
  ContractFields,
  ContractRow,
  NewContract,
} from './contracts.types.js';

const SELECT_ROW = Prisma.sql`
  SELECT k.id, k."dealId", k.type, k.status, k.price::text AS price,
         k.currency, k.deposit::text AS deposit, k."startDate", k."endDate",
         k."signedAt", k.terms, k."terminationReason", k."documentId",
         doc."storageKey" AS "documentKey"
  FROM contracts k
  LEFT JOIN documents doc ON doc.id = k."documentId" AND doc."deletedAt" IS NULL`;

/** One contract per deal (contracts.dealId is unique). */
export function isContractClash(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class ContractsRepository {
  async findByDeal(dealId: string, db: DbClient): Promise<ContractRow | null> {
    const rows = await db.$queryRaw<ContractRow[]>`
      ${SELECT_ROW} WHERE k."dealId" = ${dealId}::uuid`;
    return rows[0] ?? null;
  }

  /** The deal's contract, locked until the transaction ends. */
  async lockByDeal(dealId: string, db: DbClient): Promise<ContractRow | null> {
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM contracts WHERE "dealId" = ${dealId}::uuid FOR UPDATE`;
    return locked.length > 0 ? this.findByDeal(dealId, db) : null;
  }

  /** The accepted offer's amount (decimal string), or null. */
  async acceptedOfferAmount(
    dealId: string,
    db: DbClient,
  ): Promise<string | null> {
    const offer = await db.offer.findFirst({
      where: { dealId, status: OfferStatus.ACCEPTED },
      select: { amount: true },
    });
    return offer?.amount.toFixed(2) ?? null;
  }

  /** Throws Prisma P2002 when the deal already has a contract. */
  async create(contract: NewContract, db: DbClient): Promise<string> {
    const { id } = await db.contract.create({
      data: { ...contract, status: ContractStatus.DRAFT },
      select: { id: true },
    });
    return id;
  }

  async update(
    id: string,
    fields: Partial<ContractFields>,
    db: DbClient,
  ): Promise<void> {
    await db.contract.update({ where: { id }, data: fields });
  }

  async setStatus(
    id: string,
    change: {
      status: ContractStatus;
      signedAt?: Date;
      terminationReason?: string;
    },
    db: DbClient,
  ): Promise<void> {
    await db.contract.update({ where: { id }, data: change });
  }

  /**
   * Saves the signed PDF as a private CONTRACT document and links it; the
   * one it replaces is soft-deleted. Answers the replaced storage key.
   */
  async attachDocument(
    contract: ContractRow,
    document: {
      fileName: string;
      sizeBytes: number;
      storageKey: string;
      uploadedById: string;
    },
    db: DbClient,
  ): Promise<string | null> {
    const { id } = await db.document.create({
      data: {
        ...document,
        type: DocumentType.CONTRACT,
        mimeType: 'application/pdf',
        isPrivate: true,
        contractFile: true,
        dealId: contract.dealId,
      },
      select: { id: true },
    });
    if (contract.documentId) {
      await db.document.update({
        where: { id: contract.documentId },
        data: { deletedAt: new Date() },
      });
    }
    await db.contract.update({
      where: { id: contract.id },
      data: { documentId: id },
    });
    return contract.documentKey;
  }
}
