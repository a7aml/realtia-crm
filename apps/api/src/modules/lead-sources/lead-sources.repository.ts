import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type {
  LeadSourceRecord,
  LeadSourceStatsRow,
} from './lead-sources.types.js';

const SELECT = {
  id: true,
  name: true,
  isActive: true,
  sortOrder: true,
  isSystem: true,
} as const;

/** One name per source, ignoring case (partial unique index on lower(name)). */
export function isNameClash(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class LeadSourcesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every source in dropdown order (a small table). */
  findAll(): Promise<LeadSourceRecord[]> {
    return this.prisma.leadSource.findMany({
      select: SELECT,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Every source with its clients and won deals in the period (lead-sources
   * md §1). Uses clients (leadSourceId, createdAt) and deals (clientId).
   */
  withStats(range: DateRange): Promise<LeadSourceStatsRow[]> {
    return this.prisma.$queryRaw<LeadSourceStatsRow[]>`
      SELECT s.id, s.name, s."isActive", s."sortOrder", s."isSystem",
        (SELECT count(*)::int FROM clients c
          WHERE c."leadSourceId" = s.id AND c."deletedAt" IS NULL
            AND c."createdAt" >= ${range.start} AND c."createdAt" < ${range.end}) AS clients,
        (SELECT count(*)::int FROM deals d JOIN clients c ON c.id = d."clientId"
          WHERE c."leadSourceId" = s.id AND d.stage = 'WON' AND d."deletedAt" IS NULL
            AND d."closedAt" >= ${range.start} AND d."closedAt" < ${range.end}) AS "wonDeals",
        (SELECT count(*)::int FROM clients c WHERE c."leadSourceId" = s.id) AS "totalClients"
      FROM lead_sources s
      ORDER BY s."sortOrder", s.name`;
  }

  findById(id: string, db: DbClient = this.prisma) {
    return db.leadSource.findUnique({ where: { id }, select: SELECT });
  }

  /** Locks the source until the transaction ends. */
  async lock(id: string, db: DbClient): Promise<LeadSourceRecord | null> {
    await db.$queryRaw`SELECT id FROM lead_sources WHERE id = ${id}::uuid FOR UPDATE`;
    return this.findById(id, db);
  }

  async isActive(id: string): Promise<boolean> {
    const source = await this.prisma.leadSource.findUnique({
      where: { id },
      select: { isActive: true },
    });
    return source?.isActive ?? false;
  }

  async exists(id: string): Promise<boolean> {
    return (await this.prisma.leadSource.count({ where: { id } })) > 0;
  }

  /** Clients using the source, deleted ones too (they keep history). */
  countClients(id: string, db: DbClient): Promise<number> {
    return db.client.count({ where: { leadSourceId: id } });
  }

  /** New sources go last. Throws P2002 on a name clash. */
  async create(name: string, db: DbClient): Promise<string> {
    const last = await db.leadSource.aggregate({ _max: { sortOrder: true } });
    const { id } = await db.leadSource.create({
      data: { name, sortOrder: (last._max.sortOrder ?? 0) + 10 },
      select: { id: true },
    });
    return id;
  }

  async update(
    id: string,
    data: { name?: string; isActive?: boolean },
    db: DbClient,
  ): Promise<void> {
    await db.leadSource.update({ where: { id }, data });
  }

  async delete(id: string, db: DbClient): Promise<void> {
    await db.leadSource.delete({ where: { id } });
  }

  /** Locks every source (order changes touch them all). */
  async lockAll(db: DbClient): Promise<string[]> {
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM lead_sources ORDER BY id FOR UPDATE`;
    return rows.map((row) => row.id);
  }

  async setOrder(ids: string[], db: DbClient): Promise<void> {
    for (const [index, id] of ids.entries()) {
      await db.leadSource.update({
        where: { id },
        data: { sortOrder: (index + 1) * 10 },
      });
    }
  }
}
