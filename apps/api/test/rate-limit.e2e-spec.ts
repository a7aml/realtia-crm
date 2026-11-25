import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { RedisThrottlerStorage } from '../src/common/rate-limit/redis-throttler.storage.js';

const TTL_MS = 60_000;
const BLOCK_MS = 60_000;
const LIMIT = 3;

describe('RedisThrottlerStorage (against real Redis)', () => {
  let redis: Redis;
  let storage: RedisThrottlerStorage;

  beforeAll(() => {
    redis = new Redis(process.env.REDIS_URL ?? '', {
      keyPrefix: `realtia:test:`,
    });
    storage = new RedisThrottlerStorage(redis);
  });

  afterAll(() => {
    redis.disconnect();
  });

  const hit = (key: string) =>
    storage.increment(key, TTL_MS, LIMIT, BLOCK_MS, 'auth');

  it('counts hits and blocks once the limit is passed', async () => {
    const key = randomUUID();

    for (let count = 1; count <= LIMIT; count += 1) {
      expect(await hit(key)).toMatchObject({
        totalHits: count,
        isBlocked: false,
      });
    }
    const blocked = await hit(key);

    expect(blocked.isBlocked).toBe(true);
    expect(blocked.timeToBlockExpire).toBe(60);
  });

  it('keeps separate counts per key and per throttler', async () => {
    const key = randomUUID();
    await hit(key);

    expect(await hit(randomUUID())).toMatchObject({ totalHits: 1 });
    expect(
      await storage.increment(key, TTL_MS, LIMIT, BLOCK_MS, 'default'),
    ).toMatchObject({
      totalHits: 1,
    });
  });
});
