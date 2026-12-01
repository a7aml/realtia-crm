import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

/**
 * A database handle that is either the client or an open transaction.
 * Repositories accept one so several writes can commit together.
 */
export type DbClient = Prisma.TransactionClient;

type Hook = () => Promise<void>;

/** Work to do once a transaction run by TransactionRunner has committed. */
const pending = new WeakMap<object, Hook[]>();

const logger = new Logger('TransactionRunner');

/**
 * Runs `hook` after `db` commits, or at once when `db` is not a transaction
 * opened by TransactionRunner (the write has already committed). Never on
 * a rollback. A failing hook is logged; it cannot undo the commit.
 */
export function afterCommit(db: DbClient, hook: Hook): void {
  const hooks = pending.get(db);
  if (hooks) {
    hooks.push(hook);
  } else {
    void runHooks([hook]);
  }
}

async function runHooks(hooks: Hook[]): Promise<void> {
  for (const hook of hooks) {
    try {
      await hook();
    } catch (error) {
      logger.warn({
        msg: 'After-commit work failed',
        err: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

/**
 * Unit of Work: runs `work` in one transaction. Services pass the handle to
 * repositories without touching Prisma themselves. Keep the work short and
 * never call external services inside it (scalability rules §7); register
 * them with `afterCommit` instead.
 */
@Injectable()
export class TransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(work: (tx: DbClient) => Promise<T>): Promise<T> {
    let hooks: Hook[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      hooks = [];
      pending.set(tx, hooks);
      return work(tx);
    });
    await runHooks(hooks);
    return result;
  }
}
