import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Redis } from 'ioredis';

/**
 * Fixed window per key, matching @nestjs/throttler's in-memory storage:
 * count hits for `ttl`; once over `limit`, block for `blockDuration`.
 * Runs atomically in Redis so every API instance shares the same counts.
 *
 * KEYS: hits, block. ARGV: ttl ms, limit, block ms.
 * Returns: { hits, hits ttl ms, blocked (0|1), block ttl ms }.
 */
const INCREMENT_SCRIPT = `
local blockTtl = redis.call('PTTL', KEYS[2])
if blockTtl > 0 then
  local hits = tonumber(redis.call('GET', KEYS[1]) or '0')
  return { hits, redis.call('PTTL', KEYS[1]), 1, blockTtl }
end
local limit = tonumber(ARGV[2])
if tonumber(redis.call('GET', KEYS[1]) or '0') > limit then
  redis.call('DEL', KEYS[1])
end
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if hits > limit then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  return { hits, ttl, 1, tonumber(ARGV[3]) }
end
return { hits, ttl, 0, 0 }
`;

type ScriptResult = [number, number, number, number];
type ThrottlerStorageRecord = Awaited<
  ReturnType<ThrottlerStorage['increment']>
>;

const toSeconds = (milliseconds: number): number =>
  Math.max(0, Math.ceil(milliseconds / 1000));

/** Adapter: @nestjs/throttler storage backed by the shared Redis client. */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const baseKey = `rate-limit:${throttlerName}:${key}`;
    const [totalHits, ttlMs, blocked, blockMs] = (await this.redis.eval(
      INCREMENT_SCRIPT,
      2,
      `${baseKey}:hits`,
      `${baseKey}:block`,
      ttl,
      limit,
      blockDuration,
    )) as ScriptResult;
    return {
      totalHits,
      timeToExpire: toSeconds(ttlMs),
      isBlocked: blocked === 1,
      timeToBlockExpire: toSeconds(blockMs),
    };
  }
}
