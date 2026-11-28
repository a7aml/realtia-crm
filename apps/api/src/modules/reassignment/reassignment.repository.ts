import { Injectable } from '@nestjs/common';
import {
  Prisma,
  UserRole,
  UserStatus,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { MovedViewing, Root, TargetAgent } from './reassignment.types.js';

/** A row and when it last changed (for the preview snapshot). */
export interface Stamped {
  id: string;
  updatedAt: Date;
}

export interface Dependents {
  properties: Stamped[];
  deals: Stamped[];
  viewings: (MovedViewing & { updatedAt: Date })[];
  tasks: Stamped[];
}

export interface CalendarClash {
  viewingId: string;
  clashId: string;
  clashScheduledAt: Date;
  clashPropertyTitle: string;
}

export interface UnassignedRow {
  agentId: string;
  profileId: string;
  firstName: string;
  lastName: string;
  clients: number;
  owners: number;
  properties: number;
  openDeals: number;
}

const OPEN_DEAL = Prisma.sql`d.stage NOT IN ('WON', 'LOST') AND d."deletedAt" IS NULL`;
const OPEN_TASK = Prisma.sql`t.status IN ('TODO', 'IN_PROGRESS')`;
const ACTIVE_VIEWING = Prisma.sql`v.status IN ('REQUESTED', 'CONFIRMED')`;

const uuids = (ids: string[]) => Prisma.sql`${ids}::uuid[]`;

@Injectable()
export class ReassignmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  get reader(): DbClient {
    return this.prisma;
  }

  /** An agent by user id, with their status. */
  async agentByUser(
    userId: string,
    db: DbClient,
  ): Promise<(TargetAgent & { status: UserStatus }) | null> {
    const user = await db.user.findFirst({
      where: { id: userId, role: UserRole.AGENT },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        status: true,
        agentProfile: { select: { id: true } },
      },
    });
    if (!user?.agentProfile) return null;
    return {
      profileId: user.agentProfile.id,
      userId: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
    };
  }

  /** Users of agent profiles (to move tasks and notify). */
  async userIdsOf(
    profileIds: string[],
    db: DbClient,
  ): Promise<Map<string, string>> {
    const rows = await db.agentProfile.findMany({
      where: { id: { in: profileIds } },
      select: { id: true, userId: true },
    });
    return new Map(rows.map((row) => [row.id, row.userId]));
  }

  /** Selected live clients and owners, with their current agent. */
  async selectedRoots(
    clientIds: string[],
    ownerIds: string[],
    db: DbClient,
  ): Promise<Root[]> {
    return db.$queryRaw<Root[]>`
      SELECT 'client' AS kind, c.id, c."assignedAgentId" AS "agentProfileId",
             c."firstName" || ' ' || c."lastName" AS name
      FROM clients c
      WHERE c.id = ANY(${uuids(clientIds)}) AND c."deletedAt" IS NULL
      UNION ALL
      SELECT 'owner' AS kind, o.id, o."assignedAgentId" AS "agentProfileId",
             o."firstName" || ' ' || o."lastName" AS name
      FROM owners o
      WHERE o.id = ANY(${uuids(ownerIds)}) AND o."deletedAt" IS NULL`;
  }

  /** Every live client and owner of an agent (mode 2). */
  async rootsOfAgent(agentProfileId: string, db: DbClient): Promise<Root[]> {
    return db.$queryRaw<Root[]>`
      SELECT 'client' AS kind, c.id, c."assignedAgentId" AS "agentProfileId",
             c."firstName" || ' ' || c."lastName" AS name
      FROM clients c
      WHERE c."assignedAgentId" = ${agentProfileId}::uuid AND c."deletedAt" IS NULL
      UNION ALL
      SELECT 'owner' AS kind, o.id, o."assignedAgentId" AS "agentProfileId",
             o."firstName" || ' ' || o."lastName" AS name
      FROM owners o
      WHERE o."assignedAgentId" = ${agentProfileId}::uuid AND o."deletedAt" IS NULL
      ORDER BY kind, id`;
  }

  /** updatedAt of the roots themselves, for the snapshot. */
  async rootStamps(
    clientIds: string[],
    ownerIds: string[],
    db: DbClient,
  ): Promise<Stamped[]> {
    return db.$queryRaw<Stamped[]>`
      SELECT id, "updatedAt" FROM clients WHERE id = ANY(${uuids(clientIds)})
      UNION ALL
      SELECT id, "updatedAt" FROM owners WHERE id = ANY(${uuids(ownerIds)})`;
  }

  /**
   * What moves with the roots (reassignment.md §2): the clients' open deals
   * and upcoming viewings, the owners' properties, and the open tasks linked
   * to any of them that the old agent holds (decision).
   */
  async dependents(
    clientIds: string[],
    ownerIds: string[],
    now: Date,
    db: DbClient,
  ): Promise<Dependents> {
    const [deals, viewings, properties] = await Promise.all([
      db.$queryRaw<Stamped[]>`
        SELECT d.id, d."updatedAt" FROM deals d
        JOIN clients c ON c.id = d."clientId"
        WHERE d."clientId" = ANY(${uuids(clientIds)})
          AND d."agentId" = c."assignedAgentId" AND ${OPEN_DEAL}
        ORDER BY d.id`,
      db.$queryRaw<(MovedViewing & { updatedAt: Date })[]>`
        SELECT v.id, v."clientId", v."agentId" AS "agentProfileId",
               v."scheduledAt", v."durationMinutes", v."updatedAt",
               p.title AS "propertyTitle"
        FROM viewings v
        JOIN clients c ON c.id = v."clientId"
        JOIN properties p ON p.id = v."propertyId"
        WHERE v."clientId" = ANY(${uuids(clientIds)})
          AND v."agentId" = c."assignedAgentId" AND ${ACTIVE_VIEWING}
          AND v."scheduledAt" > ${now}
        ORDER BY v."scheduledAt", v.id`,
      db.$queryRaw<Stamped[]>`
        SELECT p.id, p."updatedAt" FROM properties p
        JOIN owners o ON o.id = p."ownerId"
        WHERE p."ownerId" = ANY(${uuids(ownerIds)})
          AND p."agentId" = o."assignedAgentId" AND p."deletedAt" IS NULL
        ORDER BY p.id`,
    ]);
    const dealIds = deals.map((deal) => deal.id);
    const propertyIds = properties.map((property) => property.id);
    // A task moves when it is open, linked to a moving record, and held by
    // the agent that record belongs to now.
    const tasks = await db.$queryRaw<Stamped[]>`
      SELECT DISTINCT t.id, t."updatedAt" FROM tasks t
      JOIN agent_profiles a ON a."userId" = t."assignedToId"
      LEFT JOIN clients c ON c.id = t."clientId"
      LEFT JOIN deals d ON d.id = t."dealId"
      LEFT JOIN owners o ON o.id = t."ownerId"
      LEFT JOIN properties p ON p.id = t."propertyId"
      WHERE ${OPEN_TASK} AND (
        (t."clientId" = ANY(${uuids(clientIds)}) AND a.id = c."assignedAgentId")
        OR (t."dealId" = ANY(${uuids(dealIds)}) AND a.id = d."agentId")
        OR (t."ownerId" = ANY(${uuids(ownerIds)}) AND a.id = o."assignedAgentId")
        OR (t."propertyId" = ANY(${uuids(propertyIds)}) AND a.id = p."agentId")
      )
      ORDER BY t.id`;
    return { properties, deals, viewings, tasks };
  }

  /**
   * Moved viewings that overlap the target agent's own requested or
   * confirmed viewings (reassignment.md §3).
   */
  async calendarClashes(
    viewingIds: string[],
    targetProfileId: string,
    db: DbClient,
  ): Promise<CalendarClash[]> {
    if (viewingIds.length === 0) return [];
    return db.$queryRaw<CalendarClash[]>`
      SELECT m.id AS "viewingId", t.id AS "clashId",
             t."scheduledAt" AS "clashScheduledAt", tp.title AS "clashPropertyTitle"
      FROM viewings m
      JOIN viewings t ON t."agentId" = ${targetProfileId}::uuid
        AND t.status IN ('REQUESTED', 'CONFIRMED')
        AND t."scheduledAt" < m."scheduledAt" + make_interval(mins => m."durationMinutes")
        AND m."scheduledAt" < t."scheduledAt" + make_interval(mins => t."durationMinutes")
      JOIN properties tp ON tp.id = t."propertyId"
      WHERE m.id = ANY(${uuids(viewingIds)})
      ORDER BY m."scheduledAt", m.id, t."scheduledAt"`;
  }

  /** The clashing target viewings' stamps (they count in the snapshot). */
  async viewingStamps(ids: string[], db: DbClient): Promise<Stamped[]> {
    if (ids.length === 0) return [];
    return db.$queryRaw<Stamped[]>`
      SELECT id, "updatedAt" FROM viewings WHERE id = ANY(${uuids(ids)})`;
  }

  /**
   * Locks the agents involved (their calendars, as bookings do) in id
   * order, then the roots; nothing else moves them meanwhile.
   */
  async lock(
    agentProfileIds: string[],
    clientIds: string[],
    ownerIds: string[],
    db: DbClient,
  ): Promise<void> {
    // Unassigned roots have no agent; there is nothing of theirs to lock.
    const agents = [...new Set(agentProfileIds.filter(Boolean))].sort();
    await db.$queryRaw`
      SELECT id FROM agent_profiles WHERE id = ANY(${uuids(agents)})
      ORDER BY id FOR UPDATE`;
    await db.$queryRaw`
      SELECT id FROM clients WHERE id = ANY(${uuids(clientIds)})
      ORDER BY id FOR UPDATE`;
    await db.$queryRaw`
      SELECT id FROM owners WHERE id = ANY(${uuids(ownerIds)})
      ORDER BY id FOR UPDATE`;
  }

  /** Moves everything in one go (the caller holds the locks). */
  async move(
    move: {
      clientIds: string[];
      ownerIds: string[];
      propertyIds: string[];
      dealIds: string[];
      viewingIds: string[];
      cancelViewingIds: string[];
      taskIds: string[];
    },
    target: TargetAgent,
    db: DbClient,
  ): Promise<void> {
    const to = target.profileId;
    await db.client.updateMany({
      where: { id: { in: move.clientIds } },
      data: { assignedAgentId: to },
    });
    await db.owner.updateMany({
      where: { id: { in: move.ownerIds } },
      data: { assignedAgentId: to },
    });
    await db.property.updateMany({
      where: { id: { in: move.propertyIds } },
      data: { agentId: to },
    });
    await db.deal.updateMany({
      where: { id: { in: move.dealIds } },
      data: { agentId: to },
    });
    await db.viewing.updateMany({
      where: { id: { in: move.viewingIds } },
      data: { agentId: to },
    });
    // Cancelled conflicts stay with the old agent as history.
    await db.viewing.updateMany({
      where: { id: { in: move.cancelViewingIds } },
      data: { status: ViewingStatus.CANCELLED, cancelReason: 'Reassigned' },
    });
    await db.task.updateMany({
      where: { id: { in: move.taskIds } },
      data: { assignedToId: target.userId },
    });
  }

  /**
   * Suspended agents who still own open records (reassignment.md §4 and
   * admin.md §5): lead/active clients, owners, properties, open deals.
   */
  unassigned(): Promise<UnassignedRow[]> {
    return this.prisma.$queryRaw<UnassignedRow[]>`
      SELECT * FROM (
        SELECT u.id AS "agentId", a.id AS "profileId", u."firstName", u."lastName",
          (SELECT count(*)::int FROM clients c WHERE c."assignedAgentId" = a.id
             AND c."deletedAt" IS NULL AND c.status IN ('LEAD', 'ACTIVE')) AS clients,
          (SELECT count(*)::int FROM owners o WHERE o."assignedAgentId" = a.id
             AND o."deletedAt" IS NULL) AS owners,
          (SELECT count(*)::int FROM properties p WHERE p."agentId" = a.id
             AND p."deletedAt" IS NULL) AS properties,
          (SELECT count(*)::int FROM deals d WHERE d."agentId" = a.id AND ${OPEN_DEAL}) AS "openDeals"
        FROM users u JOIN agent_profiles a ON a."userId" = u.id
        WHERE u.role = 'AGENT' AND u.status = 'SUSPENDED'
      ) x
      WHERE clients + owners + properties + "openDeals" > 0
      ORDER BY "lastName", "firstName"`;
  }
}
