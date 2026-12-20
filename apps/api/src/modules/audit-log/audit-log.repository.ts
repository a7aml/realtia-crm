import { Injectable } from '@nestjs/common';
import { type AuditSource, Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/** What to show (audit-log.md §4). Null fields are not filtered. */
export interface AuditFilter {
  range: DateRange;
  /** A user id, or "system" for rows with no actor. */
  actorId: string | null;
  entityType: string | null;
  action: string | null;
  /** One record, or a deal with its offers, contract and commission. */
  entityIds: string[] | null;
  /** By the user, or via the AI assistant (ai-assistant.md §6). */
  source: AuditSource | null;
}

export interface AuditRow {
  id: string;
  createdAt: Date;
  actorId: string | null;
  actorFirstName: string | null;
  actorLastName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  changes: unknown;
  ipAddress: string | null;
  requestId: string | null;
  source: AuditSource;
}

export interface RecordName {
  name: string | null;
  exists: boolean;
  dealId: string | null;
}

export interface ActorRow {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
}

export const SYSTEM_ACTOR = 'system';

/** Money rows are kept longer (audit-log.md §7). */
export const MONEY_ENTITY_TYPES = ['Commission', 'Contract', 'Offer'];

const uuids = (ids: string[]) => Prisma.sql`${ids}::uuid[]`;

/**
 * How each record type is named in the log. Soft-deleted records keep their
 * name but no longer "exist"; hard-deleted ones have neither.
 */
const NAME_QUERIES: Record<string, (ids: string[]) => Prisma.Sql> = {
  Client: (ids) => Prisma.sql`
    SELECT id, "firstName" || ' ' || "lastName" AS name,
           "deletedAt" IS NULL AS exists, NULL::uuid AS "dealId"
    FROM clients WHERE id = ANY(${uuids(ids)})`,
  Owner: (ids) => Prisma.sql`
    SELECT id, "firstName" || ' ' || "lastName" AS name,
           "deletedAt" IS NULL AS exists, NULL::uuid AS "dealId"
    FROM owners WHERE id = ANY(${uuids(ids)})`,
  Property: (ids) => Prisma.sql`
    SELECT id, title AS name, "deletedAt" IS NULL AS exists, NULL::uuid AS "dealId"
    FROM properties WHERE id = ANY(${uuids(ids)})`,
  Deal: (ids) => Prisma.sql`
    SELECT d.id, c."firstName" || ' ' || c."lastName" || ' · ' || p.title AS name,
           d."deletedAt" IS NULL AS exists, d.id AS "dealId"
    FROM deals d JOIN clients c ON c.id = d."clientId"
    JOIN properties p ON p.id = d."propertyId"
    WHERE d.id = ANY(${uuids(ids)})`,
  Offer: (ids) => Prisma.sql`
    SELECT o.id, 'Offer on ' || p.title AS name, true AS exists, o."dealId"
    FROM offers o JOIN deals d ON d.id = o."dealId"
    JOIN properties p ON p.id = d."propertyId"
    WHERE o.id = ANY(${uuids(ids)})`,
  Contract: (ids) => Prisma.sql`
    SELECT k.id, 'Contract for ' || p.title AS name, true AS exists, k."dealId"
    FROM contracts k JOIN deals d ON d.id = k."dealId"
    JOIN properties p ON p.id = d."propertyId"
    WHERE k.id = ANY(${uuids(ids)})`,
  Commission: (ids) => Prisma.sql`
    SELECT m.id, 'Commission on ' || p.title AS name, true AS exists, m."dealId"
    FROM commissions m JOIN deals d ON d.id = m."dealId"
    JOIN properties p ON p.id = d."propertyId"
    WHERE m.id = ANY(${uuids(ids)})`,
  Viewing: (ids) => Prisma.sql`
    SELECT v.id, 'Viewing of ' || p.title AS name, true AS exists, v."dealId"
    FROM viewings v JOIN properties p ON p.id = v."propertyId"
    WHERE v.id = ANY(${uuids(ids)})`,
  User: (ids) => Prisma.sql`
    SELECT id, "firstName" || ' ' || "lastName" AS name,
           "deletedAt" IS NULL AS exists, NULL::uuid AS "dealId"
    FROM users WHERE id = ANY(${uuids(ids)})`,
  PrivacyRequest: (ids) => Prisma.sql`
    SELECT id, CASE kind WHEN 'ACCESS' THEN 'Copy of data request'
                         ELSE 'Erasure request' END AS name,
           true AS exists, NULL::uuid AS "dealId"
    FROM privacy_requests WHERE id = ANY(${uuids(ids)})`,
  LeadSource: (ids) => Prisma.sql`
    SELECT id, name, true AS exists, NULL::uuid AS "dealId"
    FROM lead_sources WHERE id = ANY(${uuids(ids)})`,
  Activity: (ids) => Prisma.sql`
    SELECT id, COALESCE(subject, initcap(lower(type::text))) AS name,
           true AS exists, "dealId"
    FROM activities WHERE id = ANY(${uuids(ids)})`,
  Task: (ids) => Prisma.sql`
    SELECT id, title AS name, true AS exists, "dealId"
    FROM tasks WHERE id = ANY(${uuids(ids)})`,
  Document: (ids) => Prisma.sql`
    SELECT id, "fileName" AS name, "deletedAt" IS NULL AS exists, "dealId"
    FROM documents WHERE id = ANY(${uuids(ids)})`,
};

@Injectable()
export class AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Newest first. The cursor is the last row's id; rows strictly before it
   * in (createdAt, id) order follow, compared in the database so the
   * microsecond time stamps never skip or repeat a row.
   */
  list(
    filter: AuditFilter,
    after: string | null,
    limit: number,
  ): Promise<AuditRow[]> {
    const cursor = after
      ? Prisma.sql`AND (a."createdAt", a.id) < (
          SELECT "createdAt", id FROM audit_logs WHERE id = ${after}::uuid)`
      : Prisma.empty;
    return this.prisma.$queryRaw<AuditRow[]>`
      SELECT a.id, a."createdAt", a."actorId", u."firstName" AS "actorFirstName",
             u."lastName" AS "actorLastName", u.role::text AS "actorRole",
             a.action, a."entityType", a."entityId", a.changes,
             a."ipAddress", a."requestId", a.source::text AS source
      FROM audit_logs a LEFT JOIN users u ON u.id = a."actorId"
      WHERE ${this.where(filter)} ${cursor}
      ORDER BY a."createdAt" DESC, a.id DESC
      LIMIT ${limit}`;
  }

  async exists(id: string): Promise<boolean> {
    return (await this.prisma.auditLog.count({ where: { id } })) > 0;
  }

  /** Everyone who appears as an actor, for the filter (audit-log.md §4). */
  actors(): Promise<ActorRow[]> {
    return this.prisma.$queryRaw<ActorRow[]>`
      SELECT u.id, u."firstName", u."lastName", u.role::text AS role
      FROM users u
      WHERE EXISTS (SELECT 1 FROM audit_logs a WHERE a."actorId" = u.id)
      ORDER BY u."firstName", u."lastName"`;
  }

  /** A deal and the records shown on its page: offers, contract, commission. */
  async dealFamily(dealId: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT ${dealId}::uuid AS id
      UNION SELECT id FROM offers WHERE "dealId" = ${dealId}::uuid
      UNION SELECT id FROM contracts WHERE "dealId" = ${dealId}::uuid
      UNION SELECT id FROM commissions WHERE "dealId" = ${dealId}::uuid`;
    return rows.map((row) => row.id);
  }

  /** Names for the records on one page: one query per record type. */
  async recordNames(
    rows: { entityType: string; entityId: string | null }[],
  ): Promise<Map<string, RecordName>> {
    const byType = new Map<string, Set<string>>();
    for (const row of rows) {
      if (!row.entityId || !NAME_QUERIES[row.entityType]) continue;
      const ids = byType.get(row.entityType) ?? new Set<string>();
      ids.add(row.entityId);
      byType.set(row.entityType, ids);
    }
    const results = await Promise.all(
      [...byType].map(([type, ids]) =>
        this.prisma.$queryRaw<(RecordName & { id: string })[]>(
          NAME_QUERIES[type]([...ids]),
        ),
      ),
    );
    return new Map(
      results.flat().map(({ id, ...name }) => [id, name] as const),
    );
  }

  /**
   * Deletes up to `batch` rows past retention (audit-log.md §7); returns how
   * many. Money rows use their own, longer cut-off.
   */
  async deleteExpired(
    before: Date,
    moneyBefore: Date,
    batch: number,
  ): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM audit_logs WHERE id IN (
        SELECT id FROM audit_logs
        WHERE ("entityType" <> ALL(${MONEY_ENTITY_TYPES}::text[]) AND "createdAt" < ${before})
           OR ("entityType" = ANY(${MONEY_ENTITY_TYPES}::text[]) AND "createdAt" < ${moneyBefore})
        LIMIT ${batch})`;
  }

  private where(filter: AuditFilter): Prisma.Sql {
    const parts = [
      Prisma.sql`a."createdAt" >= ${filter.range.start} AND a."createdAt" < ${filter.range.end}`,
    ];
    if (filter.actorId === SYSTEM_ACTOR) {
      parts.push(Prisma.sql`a."actorId" IS NULL`);
    } else if (filter.actorId) {
      parts.push(Prisma.sql`a."actorId" = ${filter.actorId}::uuid`);
    }
    if (filter.entityType) {
      parts.push(Prisma.sql`a."entityType" = ${filter.entityType}`);
    }
    if (filter.action) parts.push(Prisma.sql`a.action = ${filter.action}`);
    if (filter.source) {
      parts.push(Prisma.sql`a.source = ${filter.source}::"AuditSource"`);
    }
    if (filter.entityIds) {
      parts.push(Prisma.sql`a."entityId" = ANY(${uuids(filter.entityIds)})`);
    }
    return Prisma.join(parts, ' AND ');
  }
}
