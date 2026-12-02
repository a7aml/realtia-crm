import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type TaskPriority,
  TaskStatus,
} from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { RECORD_COLUMN, type RecordType } from '../access/linked-records.js';
import type { RecordScope } from '../access/record-scope.js';
import { SHARED_STATUSES } from '../properties/property-status.machine.js';
import type {
  TaskClock,
  TaskFilter,
  TaskRow,
  TaskView,
} from './tasks.types.js';

const SHARED = Prisma.join(
  SHARED_STATUSES.map((status) => Prisma.sql`${status}::"PropertyStatus"`),
);
const OPEN = Prisma.sql`t.status IN ('TODO'::"TaskStatus", 'IN_PROGRESS'::"TaskStatus")`;
const CLOSED_AT = Prisma.sql`COALESCE(t."completedAt", t."updatedAt")`;

const RECORD_SQL_COLUMN: Record<RecordType, Prisma.Sql> = {
  CLIENT: Prisma.sql`t."clientId"`,
  OWNER: Prisma.sql`t."ownerId"`,
  PROPERTY: Prisma.sql`t."propertyId"`,
  DEAL: Prisma.sql`t."dealId"`,
};

const SELECT = Prisma.sql`
  SELECT t.id, t.title, t.description, t."dueAt", t.status, t.priority,
         t."completedAt", t."createdAt", t."updatedAt",
         t."assignedToId", ua."firstName" AS "assigneeFirstName",
         ua."lastName" AS "assigneeLastName",
         t."createdById", uc."firstName" AS "creatorFirstName",
         uc."lastName" AS "creatorLastName",
         CASE
           WHEN t."clientId" IS NOT NULL THEN 'CLIENT'
           WHEN t."ownerId" IS NOT NULL THEN 'OWNER'
           WHEN t."propertyId" IS NOT NULL THEN 'PROPERTY'
           WHEN t."dealId" IS NOT NULL THEN 'DEAL'
         END AS "recordType",
         COALESCE(t."clientId", t."ownerId", t."propertyId", t."dealId") AS "recordId",
         CASE
           WHEN c.id IS NOT NULL THEN c."firstName" || ' ' || c."lastName"
           WHEN o.id IS NOT NULL THEN o."firstName" || ' ' || o."lastName"
           WHEN p.id IS NOT NULL THEN p.title
           WHEN d.id IS NOT NULL THEN dp.title || ' · ' || dc."firstName" || ' ' || dc."lastName"
         END AS "recordLabel",
         COALESCE(c."assignedAgentId", o."assignedAgentId", p."agentId", d."agentId") AS "recordAgentProfileId",
         COALESCE(c."deletedAt", o."deletedAt", p."deletedAt", d."deletedAt") IS NOT NULL AS "recordDeleted",
         (p.id IS NOT NULL AND p."deletedAt" IS NULL AND p.status IN (${SHARED})) AS "sharedListing",
         dp."agentId" AS "listingAgentId"`;

const FROM = Prisma.sql`
  FROM tasks t
  JOIN users ua ON ua.id = t."assignedToId"
  JOIN users uc ON uc.id = t."createdById"
  LEFT JOIN clients c ON c.id = t."clientId"
  LEFT JOIN owners o ON o.id = t."ownerId"
  LEFT JOIN properties p ON p.id = t."propertyId"
  LEFT JOIN deals d ON d.id = t."dealId"
  LEFT JOIN properties dp ON dp.id = d."propertyId"
  LEFT JOIN clients dc ON dc.id = d."clientId"`;

/** Agents see tasks assigned to or created by them (§3). */
function visible(scope: RecordScope, userId: string): Prisma.Sql {
  return scope.kind === 'agency'
    ? Prisma.sql`TRUE`
    : Prisma.sql`(t."assignedToId" = ${userId}::uuid OR t."createdById" = ${userId}::uuid)`;
}

/** The groups of the tasks page (§4), cut in the agency's time zone. */
function inView(view: TaskView, clock: TaskClock): Prisma.Sql {
  switch (view) {
    case 'overdue':
      return Prisma.sql`${OPEN} AND t."dueAt" < ${clock.now}`;
    case 'today':
      return Prisma.sql`${OPEN} AND t."dueAt" >= ${clock.now} AND t."dueAt" < ${clock.todayEnd}`;
    case 'upcoming':
      return Prisma.sql`${OPEN} AND t."dueAt" >= ${clock.todayEnd}`;
    case 'no-date':
      return Prisma.sql`${OPEN} AND t."dueAt" IS NULL`;
    case 'done':
      return Prisma.sql`NOT ${OPEN} AND ${CLOSED_AT} >= ${clock.doneSince}`;
  }
}

function orderOf(filter: TaskFilter): Prisma.Sql {
  if (filter.view === 'no-date') return Prisma.sql`t."createdAt" DESC, t.id`;
  if (filter.view === 'done') return Prisma.sql`${CLOSED_AT} DESC, t.id`;
  if (filter.view) return Prisma.sql`t."dueAt" ASC, t.id`;
  // A record's page: open first, soonest first, then the closed ones.
  return Prisma.sql`(NOT ${OPEN}), t."dueAt" ASC NULLS LAST, t."createdAt" DESC, t.id`;
}

function conditions(
  filter: TaskFilter,
  scope: RecordScope,
  userId: string,
  clock: TaskClock,
): Prisma.Sql {
  const list = [visible(scope, userId)];
  if (filter.record) {
    list.push(
      Prisma.sql`${RECORD_SQL_COLUMN[filter.record.type]} = ${filter.record.id}::uuid`,
    );
    if (!filter.includeClosed) list.push(OPEN);
  }
  if (filter.view) list.push(inView(filter.view, clock));
  if (filter.status) {
    list.push(Prisma.sql`t.status = ${filter.status}::"TaskStatus"`);
  }
  if (filter.priority) {
    list.push(Prisma.sql`t.priority = ${filter.priority}::"TaskPriority"`);
  }
  if (filter.recordType) {
    list.push(Prisma.sql`${RECORD_SQL_COLUMN[filter.recordType]} IS NOT NULL`);
  }
  if (filter.search) {
    const pattern = containsPattern(filter.search);
    list.push(Prisma.sql`lower(t.title) LIKE ${pattern} ESCAPE '\\'`);
  }
  return Prisma.join(list, ' AND ');
}

export interface TaskFields {
  title: string;
  description: string | null;
  dueAt: Date | null;
  priority: TaskPriority;
  record: { type: RecordType; id: string } | null;
}

/** The record columns for a link (all four, so a new link clears the old). */
function linkColumns(record: TaskFields['record']) {
  const columns: Record<string, string | null> = {
    clientId: null,
    ownerId: null,
    propertyId: null,
    dealId: null,
  };
  if (record) columns[RECORD_COLUMN[record.type]] = record.id;
  return columns;
}

@Injectable()
export class TasksRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string, db: DbClient = this.prisma) {
    const rows = await db.$queryRaw<TaskRow[]>`
      ${SELECT} ${FROM} WHERE t.id = ${id}::uuid`;
    return rows[0] ?? null;
  }

  async list(
    filter: TaskFilter,
    viewer: { scope: RecordScope; userId: string },
    clock: TaskClock,
    page: { page: number; pageSize: number },
  ): Promise<{ rows: TaskRow[]; total: number }> {
    const where = conditions(filter, viewer.scope, viewer.userId, clock);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<TaskRow[]>`
        ${SELECT} ${FROM} WHERE ${where}
        ORDER BY ${orderOf(filter)}
        LIMIT ${page.pageSize} OFFSET ${(page.page - 1) * page.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** Locks the task until the transaction ends. */
  async lock(id: string, db: DbClient): Promise<{ status: TaskStatus } | null> {
    const rows = await db.$queryRaw<{ status: TaskStatus }[]>`
      SELECT status FROM tasks WHERE id = ${id}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  async create(
    fields: TaskFields,
    people: { assignedToId: string; createdById: string },
    db: DbClient,
  ): Promise<string> {
    const { record, ...rest } = fields;
    const created = await db.task.create({
      data: {
        ...rest,
        ...people,
        ...linkColumns(record),
        status: TaskStatus.TODO,
      },
      select: { id: true },
    });
    return created.id;
  }

  async update(
    id: string,
    fields: Partial<TaskFields>,
    db: DbClient,
  ): Promise<void> {
    const { record, ...rest } = fields;
    await db.task.update({
      where: { id },
      data: {
        ...rest,
        ...(record !== undefined ? linkColumns(record) : {}),
      },
    });
  }

  async setStatus(
    id: string,
    status: TaskStatus,
    completedAt: Date | null,
    db: DbClient,
  ): Promise<void> {
    await db.task.update({ where: { id }, data: { status, completedAt } });
  }

  async delete(id: string, db: DbClient): Promise<void> {
    await db.task.delete({ where: { id } });
  }

  /**
   * §5: active agents with open tasks due today or before, counted. Uses
   * tasks (assignedToId, status, dueAt).
   */
  dueCounts(todayStart: Date, todayEnd: Date) {
    return this.prisma.$queryRaw<
      { userId: string; dueToday: number; overdue: number }[]
    >`
      SELECT t."assignedToId" AS "userId",
             count(*) FILTER (WHERE t."dueAt" >= ${todayStart})::int AS "dueToday",
             count(*) FILTER (WHERE t."dueAt" < ${todayStart})::int AS overdue
      FROM tasks t JOIN users u ON u.id = t."assignedToId"
      WHERE ${OPEN} AND t."dueAt" < ${todayEnd}
        AND u.role = 'AGENT'::"UserRole" AND u.status = 'ACTIVE'::"UserStatus"
        AND u."deletedAt" IS NULL
      GROUP BY t."assignedToId"`;
  }
}
