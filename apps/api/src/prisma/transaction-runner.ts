import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

/**
 * A database handle that is either the client or an open transaction.
 * Repositories accept one so several writes can commit together.
 */
export type DbClient = Prisma.TransactionClient;

/**
 * Unit of Work: runs `work` in one transaction. Services pass the handle to
 * repositories without touching Prisma themselves. Keep the work short and
 * never call external services inside it (scalability rules §7).
 */
@Injectable()
export class TransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: (tx: DbClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(work);
  }
}
