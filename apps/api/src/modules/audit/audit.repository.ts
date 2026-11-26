import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface NewAuditLog {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  changes: Prisma.InputJsonValue;
  requestId: string | null;
  ipAddress: string | null;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(entry: NewAuditLog): Promise<void> {
    await this.prisma.auditLog.create({ data: entry });
  }
}
