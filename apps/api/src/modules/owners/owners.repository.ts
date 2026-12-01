import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import { ownerErrors } from './owners.errors.js';
import type {
  ContactKeys,
  NewOwner,
  OwnerFields,
  OwnerPropertyRow,
  OwnerRecord,
} from './owners.types.js';

const UNIQUE_VIOLATION = 'P2002';
// An owner's properties shown on the detail page, newest first.
const DETAIL_PROPERTY_LIMIT = 50;

const OWNER_SELECT = {
  id: true,
  type: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  assignedAgent: {
    select: {
      userId: true,
      user: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.OwnerSelect;

type OwnerRow = Prisma.OwnerGetPayload<{ select: typeof OWNER_SELECT }>;

function toRecord(row: OwnerRow): OwnerRecord {
  const { assignedAgent, ...owner } = row;
  return {
    ...owner,
    agentId: assignedAgent?.userId ?? null,
    agentFirstName: assignedAgent?.user.firstName ?? null,
    agentLastName: assignedAgent?.user.lastName ?? null,
  };
}

/** Live owners the scope may see: the WHERE that enforces access. */
function scopeWhere(scope: RecordScope): Prisma.OwnerWhereInput {
  return scope.kind === 'agent'
    ? { deletedAt: null, assignedAgentId: scope.agentProfileId }
    : { deletedAt: null };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class OwnersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findInScope(
    id: string,
    scope: RecordScope,
  ): Promise<OwnerRecord | null> {
    const row = await this.prisma.owner.findFirst({
      where: { id, ...scopeWhere(scope) },
      select: OWNER_SELECT,
    });
    return row && toRecord(row);
  }

  async findLiveProperties(ownerId: string): Promise<OwnerPropertyRow[]> {
    const rows = await this.prisma.property.findMany({
      where: { ownerId, deletedAt: null },
      select: {
        id: true,
        title: true,
        status: true,
        listingType: true,
        price: true,
        currency: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: DETAIL_PROPERTY_LIMIT,
    });
    return rows.map((row) => ({ ...row, price: row.price.toFixed(2) }));
  }

  /**
   * True when a live owner other than `excludeId` has this email or phone.
   * Matches the partial unique indexes owners_email_live_key and
   * owners_phone_live_key, so both lookups use them.
   */
  async hasDuplicate(
    contact: ContactKeys,
    excludeId: string | null,
  ): Promise<boolean> {
    if (!contact.email && !contact.phone) return false;
    const rows = await this.prisma.$queryRaw<{ found: number }[]>`
      SELECT 1 AS found FROM owners
      WHERE "deletedAt" IS NULL
        AND id IS DISTINCT FROM ${excludeId}::uuid
        AND (
          ("email" IS NOT NULL AND lower("email") = ${contact.email})
          OR ("phone" IS NOT NULL AND "phone" = ${contact.phone})
        )
      LIMIT 1`;
    return rows.length > 0;
  }

  /** A concurrent duplicate is caught by the unique indexes. */
  async create(data: NewOwner, db: DbClient): Promise<OwnerRecord> {
    try {
      const row = await db.owner.create({ data, select: OWNER_SELECT });
      return toRecord(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw ownerErrors.duplicate();
      throw error;
    }
  }

  async update(
    id: string,
    changes: Partial<OwnerFields>,
    db: DbClient,
  ): Promise<OwnerRecord> {
    try {
      const row = await db.owner.update({
        where: { id },
        data: changes,
        select: OWNER_SELECT,
      });
      return toRecord(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw ownerErrors.duplicate();
      throw error;
    }
  }

  /**
   * Locks the owner row until the transaction ends, so no property can be
   * attached to it while a delete is deciding. False if out of scope.
   */
  async lockForWrite(
    id: string,
    agentProfileId: string,
    db: DbClient,
  ): Promise<boolean> {
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM owners
      WHERE id = ${id}::uuid AND "assignedAgentId" = ${agentProfileId}::uuid
        AND "deletedAt" IS NULL
      FOR UPDATE`;
    return rows.length > 0;
  }

  /**
   * Share-locks the agent's live owner until the transaction ends: a
   * property can be attached while no delete of the owner runs. False if
   * the owner is not the agent's or was deleted.
   */
  async lockForShare(
    id: string,
    agentProfileId: string,
    db: DbClient,
  ): Promise<boolean> {
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM owners
      WHERE id = ${id}::uuid AND "assignedAgentId" = ${agentProfileId}::uuid
        AND "deletedAt" IS NULL
      FOR SHARE`;
    return rows.length > 0;
  }

  countLiveProperties(ownerId: string, db: DbClient): Promise<number> {
    return db.property.count({ where: { ownerId, deletedAt: null } });
  }

  /**
   * Its documents go with it, removed for good after 30 days (documents.md
   * §4), and its open tasks are cancelled (tasks.md §6).
   */
  async softDelete(id: string, deletedAt: Date, db: DbClient): Promise<void> {
    await db.owner.update({ where: { id }, data: { deletedAt } });
    await db.document.updateMany({
      where: { ownerId: id, deletedAt: null },
      data: { deletedAt },
    });
    // Its open tasks are cancelled; done ones stay as history (tasks.md §6).
    await db.task.updateMany({
      where: { ownerId: id, status: { in: ['TODO', 'IN_PROGRESS'] } },
      data: { status: 'CANCELLED', completedAt: null },
    });
  }
}
