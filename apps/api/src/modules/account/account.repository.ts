import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const ACCOUNT_SELECT = {
  id: true,
  email: true,
  role: true,
  firstName: true,
  lastName: true,
  phone: true,
  avatarStorageKey: true,
  createdAt: true,
  lastLoginAt: true,
  agentProfile: {
    select: {
      licenseNumber: true,
      saleCommissionRate: true,
      rentalCommissionRate: true,
    },
  },
} satisfies Prisma.UserSelect;

export type AccountRecord = Prisma.UserGetPayload<{
  select: typeof ACCOUNT_SELECT;
}>;

/** Fields a user may change on their own account (account.md §2). */
export interface AccountChanges {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  avatarStorageKey?: string | null;
}

@Injectable()
export class AccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(
    userId: string,
    db: DbClient = this.prisma,
  ): Promise<AccountRecord | null> {
    return db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: ACCOUNT_SELECT,
    });
  }

  /** The row locked for the rest of the transaction (concurrent edits queue). */
  async lock(userId: string, db: DbClient): Promise<AccountRecord | null> {
    await db.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
    return this.find(userId, db);
  }

  async update(
    userId: string,
    changes: AccountChanges,
    db: DbClient,
  ): Promise<void> {
    await db.user.update({ where: { id: userId }, data: changes });
  }
}
