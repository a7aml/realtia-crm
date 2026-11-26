import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { LeadSourceRecord } from './lead-sources.types.js';

/** lead_sources is a small, fixed table: no extra index needed (§5.1). */
@Injectable()
export class LeadSourcesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<LeadSourceRecord[]> {
    return this.prisma.leadSource.findMany({
      select: { id: true, name: true, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async isActive(id: string): Promise<boolean> {
    const source = await this.prisma.leadSource.findUnique({
      where: { id },
      select: { isActive: true },
    });
    return source?.isActive ?? false;
  }
}
