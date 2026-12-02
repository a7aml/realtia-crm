import { Injectable } from '@nestjs/common';
import { type ActivityType, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { RECORD_COLUMN, type RecordType } from '../access/linked-records.js';
import type { ActivityRow, DealClientWindow } from './activities.types.js';

const RECORD_SQL_COLUMN: Record<RecordType, Prisma.Sql> = {
  CLIENT: Prisma.sql`a."clientId"`,
  OWNER: Prisma.sql`a."ownerId"`,
  PROPERTY: Prisma.sql`a."propertyId"`,
  DEAL: Prisma.sql`a."dealId"`,
};

const SELECT = Prisma.sql`
  SELECT a.id, a.type, a.subject, a.body, a."occurredAt", a."createdAt",
         a."createdById", u."firstName" AS "authorFirstName",
         u."lastName" AS "authorLastName",
         CASE
           WHEN a."clientId" IS NOT NULL THEN 'CLIENT'
           WHEN a."ownerId" IS NOT NULL THEN 'OWNER'
           WHEN a."propertyId" IS NOT NULL THEN 'PROPERTY'
           WHEN a."dealId" IS NOT NULL THEN 'DEAL'
         END AS "recordType",
         COALESCE(a."clientId", a."ownerId", a."propertyId", a."dealId") AS "recordId"
  FROM activities a JOIN users u ON u.id = a."createdById"`;

export interface ActivityFields {
  type: ActivityType;
  subject: string | null;
  body: string | null;
  occurredAt: Date;
}

@Injectable()
export class ActivitiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<ActivityRow | null> {
    const rows = await this.prisma.$queryRaw<ActivityRow[]>`
      ${SELECT} WHERE a.id = ${id}::uuid`;
    return rows[0] ?? null;
  }

  /** A deal's client and start: its page also shows their activities (§3). */
  async dealClientWindow(dealId: string): Promise<DealClientWindow | null> {
    const deal = await this.prisma.deal.findUnique({
      where: { id: dealId },
      select: { clientId: true, createdAt: true },
    });
    return deal ? { clientId: deal.clientId, since: deal.createdAt } : null;
  }

  /**
   * One record's activities, newest first. Uses the (record, occurredAt)
   * indexes; a deal also takes its client's since the deal began.
   */
  async list(
    record: { type: RecordType; id: string },
    dealClient: DealClientWindow | null,
    type: ActivityType | null,
    page: { page: number; pageSize: number },
  ): Promise<{ rows: ActivityRow[]; total: number }> {
    const own = Prisma.sql`${RECORD_SQL_COLUMN[record.type]} = ${record.id}::uuid`;
    const scope = dealClient
      ? Prisma.sql`(${own} OR (a."clientId" = ${dealClient.clientId}::uuid AND a."occurredAt" >= ${dealClient.since}))`
      : own;
    const where = type
      ? Prisma.sql`${scope} AND a.type = ${type}::"ActivityType"`
      : scope;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ActivityRow[]>`
        ${SELECT} WHERE ${where}
        ORDER BY a."occurredAt" DESC, a.id DESC
        LIMIT ${page.pageSize} OFFSET ${(page.page - 1) * page.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM activities a WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  async create(
    fields: ActivityFields,
    record: { type: RecordType; id: string },
    createdById: string,
    db: DbClient,
  ): Promise<string> {
    const created = await db.activity.create({
      data: { ...fields, createdById, [RECORD_COLUMN[record.type]]: record.id },
      select: { id: true },
    });
    return created.id;
  }

  /** Locks the activity until the transaction ends; null when gone. */
  async lock(
    id: string,
    db: DbClient,
  ): Promise<{ createdById: string; createdAt: Date } | null> {
    const rows = await db.$queryRaw<{ createdById: string; createdAt: Date }[]>`
      SELECT "createdById", "createdAt" FROM activities
      WHERE id = ${id}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  async update(
    id: string,
    fields: Partial<ActivityFields>,
    db: DbClient,
  ): Promise<void> {
    await db.activity.update({ where: { id }, data: fields });
  }

  async delete(id: string, db: DbClient): Promise<void> {
    await db.activity.delete({ where: { id } });
  }
}
