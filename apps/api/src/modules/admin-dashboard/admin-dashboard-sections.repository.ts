import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ActivityRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: Date;
  actorFirstName: string | null;
  actorLastName: string | null;
  /** The account's current name, when the entity is a user that still exists. */
  entityFirstName: string | null;
  entityLastName: string | null;
  changes: Prisma.JsonValue;
}

/**
 * The dashboard's recent activity. Every figure comes from the shared
 * ReportingRepository (reports.md §1), so it matches the reports.
 */
@Injectable()
export class AdminDashboardSectionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  recentActivity(limit: number): Promise<ActivityRow[]> {
    return this.prisma.$queryRaw<ActivityRow[]>`
      SELECT a.id, a.action, a."entityType", a."entityId", a."createdAt", a.changes,
             u."firstName" AS "actorFirstName", u."lastName" AS "actorLastName",
             e."firstName" AS "entityFirstName", e."lastName" AS "entityLastName"
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a."actorId"
      LEFT JOIN users e ON a."entityType" = 'User' AND e.id = a."entityId"
      ORDER BY a."createdAt" DESC
      LIMIT ${limit}`;
  }
}
