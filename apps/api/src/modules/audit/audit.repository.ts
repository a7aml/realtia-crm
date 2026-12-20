import { Injectable } from '@nestjs/common';
import type { AuditSource, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';

export interface NewAuditLog {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  changes: Prisma.InputJsonValue;
  requestId: string | null;
  ipAddress: string | null;
  source: AuditSource;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass `db` to write inside the caller's transaction. */
  async create(entry: NewAuditLog, db: DbClient = this.prisma): Promise<void> {
    await db.auditLog.create({ data: entry });
  }
}
