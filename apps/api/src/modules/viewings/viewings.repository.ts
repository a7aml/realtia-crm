import { Injectable } from '@nestjs/common';
import { Prisma, ViewingStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { RecordScope } from '../access/record-scope.js';
import { ACTIVE_STATUSES } from './viewing-status.machine.js';
import type {
  NewViewing,
  Slot,
  ViewingListQuery,
  ViewingRow,
} from './viewings.types.js';
import { MAX_DURATION } from './dto/viewing-input.dto.js';

/** One shape for every read: the viewing and the names around it. */
const SELECT_ROW = Prisma.sql`
  SELECT v.id, v."scheduledAt", v."durationMinutes", v.status, v.notes,
         v."cancelReason", v.feedback, v.rating,
         v."agentId" AS "agentProfileId", au.id AS "agentId",
         au."firstName" AS "agentFirstName", au."lastName" AS "agentLastName",
         p.id AS "propertyId", p.title AS "propertyTitle",
         p.district AS "propertyDistrict", p."agentId" AS "propertyAgentProfileId",
         c.id AS "clientId", c."firstName" AS "clientFirstName",
         c."lastName" AS "clientLastName"
  FROM viewings v
  JOIN agent_profiles a ON a.id = v."agentId"
  JOIN users au ON au.id = a."userId"
  JOIN properties p ON p.id = v."propertyId"
  JOIN clients c ON c.id = v."clientId"`;

const ACTIVE = Prisma.join(
  ACTIVE_STATUSES.map((status) => Prisma.sql`${status}::"ViewingStatus"`),
);

/**
 * Viewings the scope may read: an admin reads all; an agent reads their
 * own and, on their own listings, other agents' (shown redacted).
 */
function readable(scope: RecordScope): Prisma.Sql {
  if (scope.kind === 'agency') return Prisma.sql`TRUE`;
  const me = scope.agentProfileId;
  return Prisma.sql`(v."agentId" = ${me}::uuid OR p."agentId" = ${me}::uuid)`;
}

function filters(query: ViewingListQuery): Prisma.Sql[] {
  const list = [readable(query.scope)];
  if (query.from) list.push(Prisma.sql`v."scheduledAt" >= ${query.from}`);
  if (query.to) list.push(Prisma.sql`v."scheduledAt" < ${query.to}`);
  if (query.status) {
    list.push(Prisma.sql`v.status = ${query.status}::"ViewingStatus"`);
  }
  if (query.propertyId) {
    list.push(Prisma.sql`v."propertyId" = ${query.propertyId}::uuid`);
  }
  if (query.clientId) {
    list.push(Prisma.sql`v."clientId" = ${query.clientId}::uuid`);
  }
  if (query.scope.kind === 'agency' && query.agentId) {
    list.push(Prisma.sql`a."userId" = ${query.agentId}::uuid`);
  }
  return list;
}

@Injectable()
export class ViewingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Uses viewings (agentId|propertyId|clientId, scheduledAt) or (scheduledAt). */
  async list(
    query: ViewingListQuery,
  ): Promise<{ rows: ViewingRow[]; total: number }> {
    const where = Prisma.join(filters(query), ' AND ');
    const direction =
      query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ViewingRow[]>`
        ${SELECT_ROW}
        WHERE ${where}
        ORDER BY v."scheduledAt" ${direction}, v.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total
        FROM viewings v
        JOIN agent_profiles a ON a.id = v."agentId"
        JOIN properties p ON p.id = v."propertyId"
        WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  async findReadable(
    id: string,
    scope: RecordScope,
  ): Promise<ViewingRow | null> {
    const rows = await this.prisma.$queryRaw<ViewingRow[]>`
      ${SELECT_ROW}
      WHERE v.id = ${id}::uuid AND ${readable(scope)}`;
    return rows[0] ?? null;
  }

  async findById(id: string, db: DbClient): Promise<ViewingRow> {
    const rows = await db.$queryRaw<ViewingRow[]>`
      ${SELECT_ROW} WHERE v.id = ${id}::uuid`;
    const row = rows[0];
    if (!row) throw new Error(`Viewing ${id} vanished inside its transaction`);
    return row;
  }

  /**
   * Serializes bookings of one agent: the agent's profile row is locked
   * until the transaction ends, so two bookings cannot both pass the
   * overlap check (viewings.md §3).
   */
  async lockAgentCalendar(agentProfileId: string, db: DbClient): Promise<void> {
    await db.$queryRaw`
      SELECT id FROM agent_profiles WHERE id = ${agentProfileId}::uuid FOR UPDATE`;
  }

  /** The agent's own viewing, locked; null when it is not theirs. */
  async lockOwn(
    id: string,
    agentProfileId: string,
    db: DbClient,
  ): Promise<ViewingRow | null> {
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM viewings
      WHERE id = ${id}::uuid AND "agentId" = ${agentProfileId}::uuid
      FOR UPDATE`;
    return locked.length > 0 ? this.findById(id, db) : null;
  }

  /**
   * True when a REQUESTED or CONFIRMED viewing of the same agent or the same
   * property overlaps the slot. The lower bound (start − longest viewing)
   * lets the (agentId, scheduledAt) and (propertyId, scheduledAt) indexes
   * serve both sides of the OR.
   */
  async hasOverlap(slot: Slot, db: DbClient): Promise<boolean> {
    const earliest = new Date(slot.start.getTime() - MAX_DURATION * 60_000);
    const rows = await db.$queryRaw<{ found: number }[]>`
      SELECT 1 AS found FROM viewings v
      WHERE v.status IN (${ACTIVE})
        AND v.id IS DISTINCT FROM ${slot.excludeId}::uuid
        AND (v."agentId" = ${slot.agentProfileId}::uuid
             OR v."propertyId" = ${slot.propertyId}::uuid)
        AND v."scheduledAt" < ${slot.end}
        AND v."scheduledAt" > ${earliest}
        AND v."scheduledAt" + make_interval(mins => v."durationMinutes") > ${slot.start}
      LIMIT 1`;
    return rows.length > 0;
  }

  async create(viewing: NewViewing, db: DbClient): Promise<string> {
    const { id } = await db.viewing.create({
      data: { ...viewing, status: ViewingStatus.REQUESTED },
      select: { id: true },
    });
    return id;
  }

  async reschedule(
    id: string,
    scheduledAt: Date,
    durationMinutes: number,
    db: DbClient,
  ): Promise<void> {
    await db.viewing.update({
      where: { id },
      data: { scheduledAt, durationMinutes },
    });
  }

  async setStatus(
    id: string,
    status: ViewingStatus,
    cancelReason: string | null,
    db: DbClient,
  ): Promise<void> {
    await db.viewing.update({ where: { id }, data: { status, cancelReason } });
  }

  async setFeedback(
    id: string,
    feedback: string,
    rating: number,
    db: DbClient,
  ): Promise<void> {
    await db.viewing.update({ where: { id }, data: { feedback, rating } });
  }
}
