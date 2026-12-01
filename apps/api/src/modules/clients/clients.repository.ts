import { Injectable } from '@nestjs/common';
import { ClientStatus, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import { clientErrors } from './clients.errors.js';
import type {
  ClientFields,
  ClientRecord,
  ContactKeys,
  PreferenceValues,
} from './clients.types.js';

const UNIQUE_VIOLATION = 'P2002';

const PREFERENCE_SELECT = {
  listingType: true,
  minBudget: true,
  maxBudget: true,
  currency: true,
  propertyTypes: true,
  areas: true,
  minBedrooms: true,
  maxBedrooms: true,
  minBathrooms: true,
  minSizeSqm: true,
  maxSizeSqm: true,
  mustHaves: true,
  moveInDate: true,
} satisfies Prisma.ClientPreferenceSelect;

const CLIENT_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  intent: true,
  status: true,
  lostReason: true,
  notes: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
  leadSource: { select: { id: true, name: true } },
  assignedAgent: {
    select: {
      id: true,
      userId: true,
      user: { select: { firstName: true, lastName: true } },
    },
  },
  preference: { select: PREFERENCE_SELECT },
} satisfies Prisma.ClientSelect;

type ClientRow = Prisma.ClientGetPayload<{ select: typeof CLIENT_SELECT }>;
type PreferenceRow = NonNullable<ClientRow['preference']>;

const decimal = (value: Prisma.Decimal | null, places: number) =>
  value?.toFixed(places) ?? null;

function toPreferences(row: PreferenceRow): PreferenceValues {
  return {
    ...row,
    minBudget: decimal(row.minBudget, 2),
    maxBudget: decimal(row.maxBudget, 2),
    minSizeSqm: decimal(row.minSizeSqm, 2),
    maxSizeSqm: decimal(row.maxSizeSqm, 2),
    moveInDate: row.moveInDate?.toISOString().slice(0, 10) ?? null,
  };
}

function toRecord(row: ClientRow): ClientRecord {
  const { assignedAgent, preference, userId, ...client } = row;
  return {
    ...client,
    hasPortalAccount: userId !== null,
    preferences: preference && toPreferences(preference),
    agentProfileId: assignedAgent?.id ?? null,
    agentId: assignedAgent?.userId ?? null,
    agentFirstName: assignedAgent?.user.firstName ?? null,
    agentLastName: assignedAgent?.user.lastName ?? null,
  };
}

/** Live clients the scope may see: the WHERE that enforces access. */
function scopeWhere(scope: RecordScope): Prisma.ClientWhereInput {
  return scope.kind === 'agent'
    ? { deletedAt: null, assignedAgentId: scope.agentProfileId }
    : { deletedAt: null };
}

/** Preference values as Prisma writes them (a day becomes UTC midnight). */
function preferenceData(values: PreferenceValues) {
  return {
    ...values,
    moveInDate: values.moveInDate
      ? new Date(`${values.moveInDate}T00:00:00Z`)
      : null,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class ClientsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findInScope(
    id: string,
    scope: RecordScope,
  ): Promise<ClientRecord | null> {
    const row = await this.prisma.client.findFirst({
      where: { id, ...scopeWhere(scope) },
      select: CLIENT_SELECT,
    });
    return row && toRecord(row);
  }

  async findById(id: string, db: DbClient): Promise<ClientRecord> {
    const row = await db.client.findUniqueOrThrow({
      where: { id },
      select: CLIENT_SELECT,
    });
    return toRecord(row);
  }

  /**
   * True when a live client other than `excludeId` has this email or phone.
   * Matches clients_email_live_key and clients_phone_live_key.
   */
  async hasDuplicate(
    contact: ContactKeys,
    excludeId: string | null,
  ): Promise<boolean> {
    if (!contact.email && !contact.phone) return false;
    const rows = await this.prisma.$queryRaw<{ found: number }[]>`
      SELECT 1 AS found FROM clients
      WHERE "deletedAt" IS NULL
        AND id IS DISTINCT FROM ${excludeId}::uuid
        AND (
          ("email" IS NOT NULL AND lower("email") = ${contact.email})
          OR ("phone" IS NOT NULL AND "phone" = ${contact.phone})
        )
      LIMIT 1`;
    return rows.length > 0;
  }

  /** New clients start as leads (§2). A concurrent duplicate is caught here. */
  async create(
    data: ClientFields & { assignedAgentId: string },
    db: DbClient,
  ): Promise<string> {
    try {
      const { id } = await db.client.create({
        data: { ...data, status: ClientStatus.LEAD },
        select: { id: true },
      });
      return id;
    } catch (error) {
      if (isUniqueViolation(error)) throw clientErrors.duplicate();
      throw error;
    }
  }

  async update(
    id: string,
    changes: Partial<ClientFields>,
    db: DbClient,
  ): Promise<void> {
    try {
      await db.client.update({ where: { id }, data: changes });
    } catch (error) {
      if (isUniqueViolation(error)) throw clientErrors.duplicate();
      throw error;
    }
  }

  /**
   * Locks the agent's own live client until the transaction ends; false when
   * it is not theirs or was deleted. Writes go through this so status
   * changes, edits and the viewing that activates a lead never interleave.
   */
  async lockOwn(
    id: string,
    agentProfileId: string,
    db: DbClient,
  ): Promise<boolean> {
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM clients
      WHERE id = ${id}::uuid AND "assignedAgentId" = ${agentProfileId}::uuid
        AND "deletedAt" IS NULL
      FOR UPDATE`;
    return rows.length > 0;
  }

  async setStatus(
    id: string,
    status: ClientStatus,
    lostReason: string | null,
    db: DbClient,
  ): Promise<void> {
    await db.client.update({ where: { id }, data: { status, lostReason } });
  }

  async savePreferences(
    clientId: string,
    values: PreferenceValues,
    db: DbClient,
  ): Promise<void> {
    const data = preferenceData(values);
    await db.clientPreference.upsert({
      where: { clientId },
      create: { clientId, ...data },
      update: data,
    });
  }

  /** Viewings and deals (decision 2026-11-26). Both FKs are indexed. */
  async countHistory(id: string, db: DbClient): Promise<number> {
    const [viewings, deals] = await Promise.all([
      db.viewing.count({ where: { clientId: id } }),
      db.deal.count({ where: { clientId: id } }),
    ]);
    return viewings + deals;
  }

  /**
   * Its documents go with it, removed for good after 30 days (documents.md
   * §4), and its open tasks are cancelled (tasks.md §6).
   */
  async softDelete(id: string, deletedAt: Date, db: DbClient): Promise<void> {
    await db.client.update({ where: { id }, data: { deletedAt } });
    await db.document.updateMany({
      where: { clientId: id, deletedAt: null },
      data: { deletedAt },
    });
    // Its open tasks are cancelled; done ones stay as history (tasks.md §6).
    await db.task.updateMany({
      where: { clientId: id, status: { in: ['TODO', 'IN_PROGRESS'] } },
      data: { status: 'CANCELLED', completedAt: null },
    });
  }
}
