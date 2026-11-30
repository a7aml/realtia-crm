import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';

export interface StoredRefreshToken {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
}

export interface NewRefreshToken {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
}

export interface ActiveSessionRow {
  familyId: string;
  userAgent: string | null;
  ipAddress: string | null;
  signedInAt: Date;
  lastUsedAt: Date;
}

const STORED_SELECT = {
  id: true,
  userId: true,
  familyId: true,
  expiresAt: true,
  revokedAt: true,
  replacedById: true,
} as const;

@Injectable()
export class RefreshTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByHash(tokenHash: string): Promise<StoredRefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: STORED_SELECT,
    });
  }

  async create(token: NewRefreshToken): Promise<void> {
    await this.prisma.refreshToken.create({ data: token });
  }

  /**
   * Replaces `currentId` with a new token in one transaction. Returns false
   * when the current token was already used or revoked (including by a
   * concurrent request): the conditional update claims it only once.
   */
  async rotate(currentId: string, next: NewRefreshToken): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: next,
        select: { id: true },
      });
      const claimed = await tx.refreshToken.updateMany({
        where: { id: currentId, revokedAt: null, replacedById: null },
        data: { revokedAt: new Date(), replacedById: created.id },
      });
      if (claimed.count === 1) {
        return true;
      }
      await tx.refreshToken.delete({ where: { id: created.id } });
      return false;
    });
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * One row per signed-in device (account.md §4): the live token of each
   * family, with when the family started (sign-in) and its latest rotation.
   */
  async listActive(userId: string, now: Date): Promise<ActiveSessionRow[]> {
    const live = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      select: {
        familyId: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (live.length === 0) return [];
    const starts = await this.prisma.refreshToken.groupBy({
      by: ['familyId'],
      where: { userId, familyId: { in: live.map((row) => row.familyId) } },
      _min: { createdAt: true },
    });
    const startOf = new Map(
      starts.map((row) => [row.familyId, row._min.createdAt]),
    );
    return live.map((row) => ({
      familyId: row.familyId,
      userAgent: row.userAgent,
      ipAddress: row.ipAddress,
      lastUsedAt: row.createdAt,
      signedInAt: startOf.get(row.familyId) ?? row.createdAt,
    }));
  }

  /** Ends one of the user's sessions; 0 when it is not theirs or already over. */
  async revokeFamilyOf(userId: string, familyId: string): Promise<number> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { userId, familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  /** Ends every session of the user except `keepFamilyId`; returns how many. */
  async revokeOthers(userId: string, keepFamilyId: string): Promise<number> {
    const families = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, familyId: { not: keepFamilyId } },
      select: { familyId: true },
      distinct: ['familyId'],
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null, familyId: { not: keepFamilyId } },
      data: { revokedAt: new Date() },
    });
    return families.length;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
