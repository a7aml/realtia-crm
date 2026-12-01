import type { PrismaService } from './prisma.service.js';
import {
  afterCommit,
  type DbClient,
  TransactionRunner,
} from './transaction-runner.js';

/** A fake $transaction: a fresh handle per call; throws to roll back. */
function runner() {
  const prisma = {
    $transaction: (work: (tx: DbClient) => Promise<unknown>) =>
      work({} as DbClient),
  };
  return new TransactionRunner(prisma as unknown as PrismaService);
}

describe('afterCommit', () => {
  it('runs hooks only after the transaction has committed, in order', async () => {
    const calls: string[] = [];
    const result = await runner().run((tx) => {
      afterCommit(tx, () => {
        calls.push('first');
        return Promise.resolve();
      });
      afterCommit(tx, () => {
        calls.push('second');
        return Promise.resolve();
      });
      calls.push('work done');
      return Promise.resolve(42);
    });
    expect(result).toBe(42);
    expect(calls).toEqual(['work done', 'first', 'second']);
  });

  it('drops the hooks when the transaction rolls back', async () => {
    const hook = vi.fn(() => Promise.resolve());
    await expect(
      runner().run((tx) => {
        afterCommit(tx, hook);
        return Promise.reject(new Error('rollback'));
      }),
    ).rejects.toThrow('rollback');
    expect(hook).not.toHaveBeenCalled();
  });

  it('runs at once for a handle that is not an open transaction', async () => {
    const hook = vi.fn(() => Promise.resolve());
    afterCommit({} as DbClient, hook);
    await Promise.resolve();
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it('keeps going when one hook fails', async () => {
    const later = vi.fn(() => Promise.resolve());
    await runner().run((tx) => {
      afterCommit(tx, () => Promise.reject(new Error('redis down')));
      afterCommit(tx, later);
      return Promise.resolve();
    });
    expect(later).toHaveBeenCalledTimes(1);
  });
});
