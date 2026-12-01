import { Injectable } from '@nestjs/common';
import { type DocumentType, Prisma } from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import { SHARED_STATUSES } from '../properties/property-status.machine.js';
import {
  type DocumentFilter,
  type DocumentRow,
  type RecordRow,
  type RecordType,
  SENSITIVE_TYPES,
} from './documents.types.js';

/** The document column that points at each record type. */
export const RECORD_COLUMN = {
  CLIENT: 'clientId',
  OWNER: 'ownerId',
  PROPERTY: 'propertyId',
  DEAL: 'dealId',
} as const satisfies Record<RecordType, string>;

// Allowlisted table names (security rules §3: no user strings in SQL).
const RECORD_TABLE: Record<RecordType, Prisma.Sql> = {
  CLIENT: Prisma.sql`clients`,
  OWNER: Prisma.sql`owners`,
  PROPERTY: Prisma.sql`properties`,
  DEAL: Prisma.sql`deals`,
};

const RECORD_SQL_COLUMN: Record<RecordType, Prisma.Sql> = {
  CLIENT: Prisma.sql`doc."clientId"`,
  OWNER: Prisma.sql`doc."ownerId"`,
  PROPERTY: Prisma.sql`doc."propertyId"`,
  DEAL: Prisma.sql`doc."dealId"`,
};

const SHARED = Prisma.join(
  SHARED_STATUSES.map((status) => Prisma.sql`${status}::"PropertyStatus"`),
);
const SENSITIVE = Prisma.join(
  SENSITIVE_TYPES.map((type) => Prisma.sql`${type}::"DocumentType"`),
);

const RECORD_AGENT = Prisma.sql`COALESCE(c."assignedAgentId", o."assignedAgentId", p."agentId", d."agentId")`;

const SELECT = Prisma.sql`
  SELECT doc.id, doc.type, doc."fileName", doc."mimeType", doc."sizeBytes",
         doc."storageKey", doc."contractFile", doc."createdAt", doc."deletedAt",
         doc."uploadedById",
         u."firstName" AS "uploaderFirstName", u."lastName" AS "uploaderLastName",
         CASE
           WHEN doc."clientId" IS NOT NULL THEN 'CLIENT'
           WHEN doc."ownerId" IS NOT NULL THEN 'OWNER'
           WHEN doc."propertyId" IS NOT NULL THEN 'PROPERTY'
           WHEN doc."dealId" IS NOT NULL THEN 'DEAL'
         END AS "recordType",
         COALESCE(doc."clientId", doc."ownerId", doc."propertyId", doc."dealId") AS "recordId",
         CASE
           WHEN c.id IS NOT NULL THEN c."firstName" || ' ' || c."lastName"
           WHEN o.id IS NOT NULL THEN o."firstName" || ' ' || o."lastName"
           WHEN p.id IS NOT NULL THEN p.title
           WHEN d.id IS NOT NULL THEN dp.title || ' · ' || dc."firstName" || ' ' || dc."lastName"
         END AS "recordLabel",
         ${RECORD_AGENT} AS "recordAgentProfileId",
         ap."userId" AS "recordAgentUserId",
         au."firstName" AS "recordAgentFirstName",
         au."lastName" AS "recordAgentLastName",
         COALESCE(c."deletedAt", o."deletedAt", p."deletedAt", d."deletedAt") IS NOT NULL AS "recordDeleted",
         (p.id IS NOT NULL AND p."deletedAt" IS NULL AND p.status IN (${SHARED})) AS "sharedListing",
         dp."agentId" AS "listingAgentId"`;

const FROM = Prisma.sql`
  FROM documents doc
  JOIN users u ON u.id = doc."uploadedById"
  LEFT JOIN clients c ON c.id = doc."clientId"
  LEFT JOIN owners o ON o.id = doc."ownerId"
  LEFT JOIN properties p ON p.id = doc."propertyId"
  LEFT JOIN deals d ON d.id = doc."dealId"
  LEFT JOIN properties dp ON dp.id = d."propertyId"
  LEFT JOIN clients dc ON dc.id = d."clientId"
  LEFT JOIN agent_profiles ap ON ap.id = ${RECORD_AGENT}
  LEFT JOIN users au ON au.id = ap."userId"`;

/**
 * Which documents a user may list (documents.md §2–3), as SQL. On one
 * record's page an agent also sees the non-sensitive files of a record they
 * only read; the documents pages show the agent's own records only.
 */
function visible(scope: RecordScope, onRecordPage: boolean): Prisma.Sql {
  if (scope.kind === 'agency') return Prisma.sql`TRUE`;
  const me = scope.agentProfileId;
  const own = Prisma.sql`${RECORD_AGENT} = ${me}::uuid`;
  if (!onRecordPage) return own;
  return Prisma.sql`(${own} OR (
    doc.type NOT IN (${SENSITIVE}) AND NOT doc."contractFile" AND (
      (p.id IS NOT NULL AND p."deletedAt" IS NULL AND p.status IN (${SHARED}))
      OR dp."agentId" = ${me}::uuid)))`;
}

function conditions(filter: DocumentFilter, scope: RecordScope): Prisma.Sql {
  const list = [
    filter.deleted
      ? Prisma.sql`doc."deletedAt" IS NOT NULL AND NOT doc."contractFile"`
      : Prisma.sql`doc."deletedAt" IS NULL`,
    visible(scope, filter.record !== null),
  ];
  if (filter.record) {
    list.push(
      Prisma.sql`${RECORD_SQL_COLUMN[filter.record.type]} = ${filter.record.id}::uuid`,
    );
  }
  if (filter.recordType) {
    list.push(Prisma.sql`${RECORD_SQL_COLUMN[filter.recordType]} IS NOT NULL`);
  }
  if (filter.type) {
    list.push(Prisma.sql`doc.type = ${filter.type}::"DocumentType"`);
  }
  if (filter.agentUserId) {
    list.push(Prisma.sql`ap."userId" = ${filter.agentUserId}::uuid`);
  }
  if (filter.uploadedById) {
    list.push(Prisma.sql`doc."uploadedById" = ${filter.uploadedById}::uuid`);
  }
  if (filter.start) list.push(Prisma.sql`doc."createdAt" >= ${filter.start}`);
  if (filter.end) list.push(Prisma.sql`doc."createdAt" < ${filter.end}`);
  if (filter.search) {
    const pattern = containsPattern(filter.search);
    list.push(Prisma.sql`lower(doc."fileName") LIKE ${pattern} ESCAPE '\\'`);
  }
  return Prisma.join(list, ' AND ');
}

@Injectable()
export class DocumentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The record, deleted or not, or null when there is none. */
  async findRecord(type: RecordType, id: string): Promise<RecordRow | null> {
    const rows = await this.prisma.$queryRaw<Omit<RecordRow, 'type'>[]>(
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

  /** Locks the record until the transaction ends (the 50-file limit). */
  async lockRecord(
    type: RecordType,
    id: string,
    db: DbClient,
  ): Promise<{ deleted: boolean } | null> {
    const rows = await db.$queryRaw<{ deleted: boolean }[]>`
      SELECT "deletedAt" IS NOT NULL AS deleted
      FROM ${RECORD_TABLE[type]} WHERE id = ${id}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  countLive(type: RecordType, id: string, db: DbClient): Promise<number> {
    return db.document.count({
      where: { [RECORD_COLUMN[type]]: id, deletedAt: null },
    });
  }

  async findById(id: string, db: DbClient = this.prisma) {
    const rows = await db.$queryRaw<DocumentRow[]>`
      ${SELECT} ${FROM} WHERE doc.id = ${id}::uuid`;
    return rows[0] ?? null;
  }

  async list(
    filter: DocumentFilter,
    scope: RecordScope,
    page: { page: number; pageSize: number },
  ): Promise<{ rows: DocumentRow[]; total: number }> {
    const where = conditions(filter, scope);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<DocumentRow[]>`
        ${SELECT} ${FROM} WHERE ${where}
        ORDER BY doc."createdAt" DESC, doc.id DESC
        LIMIT ${page.pageSize} OFFSET ${(page.page - 1) * page.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** People who uploaded documents the user can list (the filter's options). */
  uploaders(scope: RecordScope) {
    return this.prisma.$queryRaw<
      { id: string; firstName: string; lastName: string }[]
    >`
      SELECT DISTINCT u.id, u."firstName", u."lastName"
      ${FROM} WHERE ${visible(scope, false)}
      ORDER BY u."firstName", u."lastName"`;
  }

  async create(
    data: {
      type: DocumentType;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      storageKey: string;
      uploadedById: string;
      record: { type: RecordType; id: string };
    },
    db: DbClient,
  ): Promise<string> {
    const { record, ...fields } = data;
    const created = await db.document.create({
      data: {
        ...fields,
        isPrivate: true,
        [RECORD_COLUMN[record.type]]: record.id,
      },
      select: { id: true },
    });
    return created.id;
  }

  async update(
    id: string,
    data: { fileName?: string; type?: DocumentType },
    db: DbClient,
  ): Promise<void> {
    await db.document.update({ where: { id }, data });
  }

  /** False when it was already deleted (a concurrent delete). */
  async softDelete(id: string, at: Date, db: DbClient): Promise<boolean> {
    const { count } = await db.document.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: at },
    });
    return count === 1;
  }

  async restore(id: string, db: DbClient): Promise<boolean> {
    const { count } = await db.document.updateMany({
      where: { id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    return count === 1;
  }

  /** Deleted before `cutoff`, oldest first, after `afterId` (keyset). */
  purgeable(cutoff: Date, afterId: string | null, limit: number) {
    return this.prisma.document.findMany({
      where: {
        deletedAt: { lt: cutoff },
        contract: null,
        ...(afterId ? { id: { gt: afterId } } : {}),
      },
      orderBy: { id: 'asc' },
      take: limit,
      select: { id: true, storageKey: true },
    });
  }

  async hardDelete(id: string): Promise<void> {
    await this.prisma.document.deleteMany({
      where: { id, deletedAt: { not: null } },
    });
  }
}
