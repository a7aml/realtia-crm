import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { SHARED_STATUSES } from '../properties/property-status.machine.js';
import type { RecordScope } from './record-scope.js';

/**
 * The records that documents and tasks attach to (documents.md §1,
 * tasks.md §1).
 */
export const RECORD_TYPES = ['CLIENT', 'OWNER', 'PROPERTY', 'DEAL'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

/** The column that points at each record type, on documents and tasks. */
export const RECORD_COLUMN = {
  CLIENT: 'clientId',
  OWNER: 'ownerId',
  PROPERTY: 'propertyId',
  DEAL: 'dealId',
} as const satisfies Record<RecordType, string>;

/** A record as attachments see it: who owns it and who else may read it. */
export interface LinkedRecord {
  type: RecordType;
  id: string;
  /** The record's agent profile (null when unassigned). */
  agentProfileId: string | null;
  /** A shared listing (properties.md §1): other agents can read it. */
  sharedListing: boolean;
  /** For a deal: the listing agent of its property. */
  listingAgentId: string | null;
  deleted: boolean;
}

type Readable = Pick<
  LinkedRecord,
  'agentProfileId' | 'sharedListing' | 'listingAgentId'
>;

const myProfile = (scope: RecordScope) =>
  scope.kind === 'agent' ? scope.agentProfileId : null;

/** Who owns and who reads a linked record (owners.md §1, deals.md §1). */
export const recordAccess = {
  /** An admin, or the agent the record belongs to. */
  owns(scope: RecordScope, agentProfileId: string | null): boolean {
    return scope.kind === 'agency' || agentProfileId === myProfile(scope);
  },

  /** Owned, a shared listing, or a deal on the viewer's listing. */
  reads(scope: RecordScope, record: Readable): boolean {
    if (recordAccess.owns(scope, record.agentProfileId)) return true;
    return (
      record.sharedListing ||
      (record.listingAgentId !== null &&
        record.listingAgentId === myProfile(scope))
    );
  },
};

// Allowlisted table names (security rules §3: no user strings in SQL).
const RECORD_TABLE: Record<RecordType, Prisma.Sql> = {
  CLIENT: Prisma.sql`clients`,
  OWNER: Prisma.sql`owners`,
  PROPERTY: Prisma.sql`properties`,
  DEAL: Prisma.sql`deals`,
};

const SHARED = Prisma.join(
  SHARED_STATUSES.map((status) => Prisma.sql`${status}::"PropertyStatus"`),
);

/** Looks up and locks the records that documents and tasks link to. */
@Injectable()
export class LinkedRecords {
  constructor(private readonly prisma: PrismaService) {}

  /** The record, deleted or not, or null when there is none. */
  async find(type: RecordType, id: string): Promise<LinkedRecord | null> {
    const rows = await this.prisma.$queryRaw<Omit<LinkedRecord, 'type'>[]>(
      type === 'CLIENT' || type === 'OWNER'
        ? Prisma.sql`
            SELECT id, "assignedAgentId" AS "agentProfileId",
                   false AS "sharedListing", NULL::uuid AS "listingAgentId",
                   "deletedAt" IS NOT NULL AS deleted
            FROM ${RECORD_TABLE[type]} WHERE id = ${id}::uuid`
        : type === 'PROPERTY'
          ? Prisma.sql`
            SELECT id, "agentId" AS "agentProfileId",
                   ("deletedAt" IS NULL AND status IN (${SHARED})) AS "sharedListing",
                   NULL::uuid AS "listingAgentId",
                   "deletedAt" IS NOT NULL AS deleted
            FROM properties WHERE id = ${id}::uuid`
          : Prisma.sql`
            SELECT d.id, d."agentId" AS "agentProfileId",
                   false AS "sharedListing", p."agentId" AS "listingAgentId",
                   d."deletedAt" IS NOT NULL AS deleted
            FROM deals d JOIN properties p ON p.id = d."propertyId"
            WHERE d.id = ${id}::uuid`,
    );
    const row = rows[0];
    return row ? { ...row, type } : null;
  }

  /**
   * Locks the record until the transaction ends, so limits and links are
   * checked against a record that cannot change or be deleted meanwhile.
   */
  async lock(
    type: RecordType,
    id: string,
    db: DbClient,
  ): Promise<{ agentProfileId: string | null; deleted: boolean } | null> {
    const agent =
      type === 'CLIENT' || type === 'OWNER'
        ? Prisma.sql`"assignedAgentId"`
        : Prisma.sql`"agentId"`;
    const rows = await db.$queryRaw<
      { agentProfileId: string | null; deleted: boolean }[]
    >`
      SELECT ${agent} AS "agentProfileId", "deletedAt" IS NOT NULL AS deleted
      FROM ${RECORD_TABLE[type]} WHERE id = ${id}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }
}
