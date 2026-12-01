import { Injectable } from '@nestjs/common';
import { Prisma, PropertyStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import type {
  NewProperty,
  PropertyFieldValues,
  PropertyRecord,
  ViewableProperty,
} from './properties.types.js';
import { SHARED_STATUSES } from './property-status.machine.js';

const PROPERTY_SELECT = {
  id: true,
  ownerId: true,
  title: true,
  description: true,
  listingType: true,
  propertyType: true,
  status: true,
  price: true,
  currency: true,
  addressLine: true,
  city: true,
  district: true,
  postalCode: true,
  country: true,
  latitude: true,
  longitude: true,
  bedrooms: true,
  bathrooms: true,
  sizeSqm: true,
  yearBuilt: true,
  features: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  owner: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
    },
  },
  agent: {
    select: {
      id: true,
      userId: true,
      user: { select: { firstName: true, lastName: true } },
    },
  },
  images: {
    select: {
      id: true,
      storageKey: true,
      url: true,
      sortOrder: true,
      isCover: true,
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.PropertySelect;

type PropertyRow = Prisma.PropertyGetPayload<{
  select: typeof PROPERTY_SELECT;
}>;

function toRecord(row: PropertyRow): PropertyRecord {
  const { agent, price, latitude, longitude, sizeSqm, ...property } = row;
  return {
    ...property,
    price: price.toFixed(2),
    latitude: latitude?.toFixed(6) ?? null,
    longitude: longitude?.toFixed(6) ?? null,
    sizeSqm: sizeSqm?.toFixed(2) ?? null,
    agentProfileId: agent?.id ?? null,
    agentId: agent?.userId ?? null,
    agentFirstName: agent?.user.firstName ?? null,
    agentLastName: agent?.user.lastName ?? null,
  };
}

/**
 * Live listings the scope may read: an admin reads all; an agent reads
 * their own and other agents' shared listings (properties.md §1).
 */
function readableWhere(scope: RecordScope): Prisma.PropertyWhereInput {
  if (scope.kind === 'agency') return { deletedAt: null };
  return {
    deletedAt: null,
    OR: [
      { agentId: scope.agentProfileId },
      { status: { in: [...SHARED_STATUSES] } },
    ],
  };
}

const SELECT_VIEWABLE = Prisma.sql`
  SELECT p.id, p.title, p.status, p."listingType", p.price::text AS price,
         p.currency, p."agentId" AS "agentProfileId"
  FROM properties p`;

@Injectable()
export class PropertiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findReadable(
    id: string,
    scope: RecordScope,
  ): Promise<PropertyRecord | null> {
    const row = await this.prisma.property.findFirst({
      where: { id, ...readableWhere(scope) },
      select: PROPERTY_SELECT,
    });
    return row && toRecord(row);
  }

  /**
   * Locks the agent's own live listing until the transaction ends and
   * loads it; null when it is not theirs, or deleted. Every write to a
   * listing or its photos goes through this, so writes never interleave.
   */
  async lockOwn(
    id: string,
    agentProfileId: string,
    db: DbClient,
  ): Promise<PropertyRecord | null> {
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM properties
      WHERE id = ${id}::uuid AND "agentId" = ${agentProfileId}::uuid
        AND "deletedAt" IS NULL
      FOR UPDATE`;
    if (locked.length === 0) return null;
    const row = await db.property.findUniqueOrThrow({
      where: { id },
      select: PROPERTY_SELECT,
    });
    return toRecord(row);
  }

  /**
   * Locks a live listing the agent may book on (their own, or another
   * agent's shared listing) until the transaction ends. Locking the row
   * serializes bookings on the same property for the overlap check.
   */
  async lockViewable(
    id: string,
    agentProfileId: string,
    db: DbClient,
  ): Promise<ViewableProperty | null> {
    const rows = await db.$queryRaw<ViewableProperty[]>`
      ${SELECT_VIEWABLE}
      WHERE p.id = ${id}::uuid AND p."deletedAt" IS NULL
        AND (p."agentId" = ${agentProfileId}::uuid
             OR p.status::text IN (${Prisma.join([...SHARED_STATUSES])}))
      FOR UPDATE`;
    return rows[0] ?? null;
  }

  /**
   * Locks a live listing whatever its agent, for changes a deal makes
   * (deals.md §4); access was checked on the deal. Null when deleted.
   */
  async lockForDeal(
    id: string,
    db: DbClient,
  ): Promise<ViewableProperty | null> {
    const rows = await db.$queryRaw<ViewableProperty[]>`
      ${SELECT_VIEWABLE}
      WHERE p.id = ${id}::uuid AND p."deletedAt" IS NULL
      FOR UPDATE`;
    return rows[0] ?? null;
  }

  async findById(id: string, db: DbClient): Promise<PropertyRecord> {
    const row = await db.property.findUniqueOrThrow({
      where: { id },
      select: PROPERTY_SELECT,
    });
    return toRecord(row);
  }

  async create(data: NewProperty, db: DbClient): Promise<string> {
    const { id } = await db.property.create({
      data: { ...data, status: PropertyStatus.DRAFT },
      select: { id: true },
    });
    return id;
  }

  async update(
    id: string,
    changes: Partial<PropertyFieldValues> & { ownerId?: string },
    db: DbClient,
  ): Promise<void> {
    await db.property.update({ where: { id }, data: changes });
  }

  async setStatus(
    id: string,
    status: PropertyStatus,
    publishedAt: Date | undefined,
    db: DbClient,
  ): Promise<void> {
    await db.property.update({ where: { id }, data: { status, publishedAt } });
  }

  /** Uses viewings (propertyId, scheduledAt). */
  countViewings(id: string, db: DbClient): Promise<number> {
    return db.viewing.count({ where: { propertyId: id } });
  }

  /**
   * Its documents go with it, removed for good after 30 days (documents.md
   * §4), and its open tasks are cancelled (tasks.md §6).
   */
  async softDelete(id: string, deletedAt: Date, db: DbClient): Promise<void> {
    await db.property.update({ where: { id }, data: { deletedAt } });
    await db.document.updateMany({
      where: { propertyId: id, deletedAt: null },
      data: { deletedAt },
    });
    // Its open tasks are cancelled; done ones stay as history (tasks.md §6).
    await db.task.updateMany({
      where: { propertyId: id, status: { in: ['TODO', 'IN_PROGRESS'] } },
      data: { status: 'CANCELLED', completedAt: null },
    });
  }
}
