import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DateRange } from '../../common/time/agency-period.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { OPEN_STAGES } from './agent-figures.repository.js';
import type {
  ActivityRow,
  DueTaskRow,
  StageRow,
  TodayViewingRow,
  TopDealRow,
} from './agent-dashboard.types.js';

const OPEN_TASKS = Prisma.sql`('TODO','IN_PROGRESS')`;
const DEALS_PER_STAGE = 3;
const TASK_LIMIT = 20;
const ACTIVITY_LIMIT = 10;
// One character more than shown, so the mapper knows to add "…".
const NOTE_CHARS = 81;
const BODY_CHARS = 201;

/**
 * The record a task or activity is linked to, by priority: deal, client,
 * property, owner (agent-dashboard.md §4). Needs the LEFT JOINs below.
 */
const LINKED_RECORD = Prisma.sql`
  CASE WHEN x."dealId" IS NOT NULL THEN 'Deal'
       WHEN x."clientId" IS NOT NULL THEN 'Client'
       WHEN x."propertyId" IS NOT NULL THEN 'Property'
       WHEN x."ownerId" IS NOT NULL THEN 'Owner' END AS "recordType",
  coalesce(x."dealId", x."clientId", x."propertyId", x."ownerId") AS "recordId",
  coalesce(dp.title, c."firstName" || ' ' || c."lastName", p.title,
           o."firstName" || ' ' || o."lastName") AS "recordName"`;
const LINKED_JOINS = Prisma.sql`
  LEFT JOIN deals d ON d.id = x."dealId"
  LEFT JOIN properties dp ON dp.id = d."propertyId"
  LEFT JOIN clients c ON c.id = x."clientId"
  LEFT JOIN properties p ON p.id = x."propertyId"
  LEFT JOIN owners o ON o.id = x."ownerId"`;

/** The agent's lists: small, ordered and limited. */
@Injectable()
export class AgentListsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Uses viewings (agentId, scheduledAt). */
  todayViewings(
    agentProfileId: string,
    today: DateRange,
  ): Promise<TodayViewingRow[]> {
    return this.prisma.$queryRaw<TodayViewingRow[]>`
      SELECT v.id, v."scheduledAt", v."durationMinutes", v.status,
             p.id AS "propertyId", p.title AS "propertyTitle", p.district,
             p.bedrooms, p."sizeSqm"::text AS "sizeSqm", p.price::text AS price,
             p.currency, c.id AS "clientId", c."firstName" AS "clientFirstName",
             c."lastName" AS "clientLastName", left(c.notes, ${NOTE_CHARS}) AS "clientNotes"
      FROM viewings v
      JOIN properties p ON p.id = v."propertyId"
      JOIN clients c ON c.id = v."clientId"
      WHERE v."agentId" = ${agentProfileId}::uuid AND v.status <> 'CANCELLED'
        AND v."scheduledAt" >= ${today.start} AND v."scheduledAt" < ${today.end}
      ORDER BY v."scheduledAt", v.id`;
  }

  /** Open tasks due today or earlier. Uses tasks (assignedToId, status, dueAt). */
  dueTasks(userId: string, todayEnd: Date): Promise<DueTaskRow[]> {
    return this.prisma.$queryRaw<DueTaskRow[]>`
      SELECT x.id, x.title, x."dueAt", x.priority, ${LINKED_RECORD}
      FROM tasks x ${LINKED_JOINS}
      WHERE x."assignedToId" = ${userId}::uuid AND x.status::text IN ${OPEN_TASKS}
        AND x."dueAt" < ${todayEnd}
      ORDER BY x."dueAt", x.id
      LIMIT ${TASK_LIMIT}`;
  }

  /** Open deals per stage. Uses deals (agentId, stage, closedAt). */
  stages(agentProfileId: string, currency: string): Promise<StageRow[]> {
    return this.prisma.$queryRaw<StageRow[]>`
      SELECT d.stage, count(*)::int AS count,
             coalesce(sum(d."expectedValue") FILTER (WHERE d.currency = ${currency}), 0)::numeric(16,2)::text AS total
      FROM deals d
      WHERE d."agentId" = ${agentProfileId}::uuid AND d."deletedAt" IS NULL
        AND d.stage::text IN ${OPEN_STAGES}
      GROUP BY d.stage`;
  }

  /** The largest open deals per stage, each with its next step (earliest open task). */
  topDeals(agentProfileId: string): Promise<TopDealRow[]> {
    return this.prisma.$queryRaw<TopDealRow[]>`
      SELECT ranked.id, ranked.stage, ranked.value, ranked.currency,
             ranked."propertyTitle", ranked."clientFirstName", ranked."clientLastName",
             (SELECT t.title FROM tasks t
              WHERE t."dealId" = ranked.id AND t.status::text IN ${OPEN_TASKS}
              ORDER BY t."dueAt" ASC NULLS LAST, t."createdAt"
              LIMIT 1) AS "nextStep"
      FROM (
        SELECT d.id, d.stage, d."expectedValue"::text AS value, d.currency,
               p.title AS "propertyTitle", c."firstName" AS "clientFirstName",
               c."lastName" AS "clientLastName",
               row_number() OVER (
                 PARTITION BY d.stage ORDER BY d."expectedValue" DESC NULLS LAST, d.id
               ) AS rank
        FROM deals d
        JOIN properties p ON p.id = d."propertyId"
        JOIN clients c ON c.id = d."clientId"
        WHERE d."agentId" = ${agentProfileId}::uuid AND d."deletedAt" IS NULL
          AND d.stage::text IN ${OPEN_STAGES}
      ) ranked
      WHERE ranked.rank <= ${DEALS_PER_STAGE}
      ORDER BY ranked.stage, ranked.rank`;
  }

  /** The agent's own activities, newest first. Uses activities (createdById, occurredAt). */
  activities(userId: string): Promise<ActivityRow[]> {
    return this.prisma.$queryRaw<ActivityRow[]>`
      SELECT x.id, x.type, x.subject, left(x.body, ${BODY_CHARS}) AS body,
             x."occurredAt", ${LINKED_RECORD}
      FROM activities x ${LINKED_JOINS}
      WHERE x."createdById" = ${userId}::uuid
      ORDER BY x."occurredAt" DESC, x.id
      LIMIT ${ACTIVITY_LIMIT}`;
  }
}
