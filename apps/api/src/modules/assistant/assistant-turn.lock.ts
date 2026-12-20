import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../common/redis/redis.constants.js';
import { TURN_LOCK_SECONDS } from './assistant.types.js';

const keyOf = (conversationId: string) => `assistant:turn:${conversationId}`;

/**
 * One turn at a time per conversation, across every API and worker
 * instance: taken when the agent sends, freed when the turn ends. The TTL
 * frees it if a worker dies mid-turn.
 */
@Injectable()
export class AssistantTurnLock {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async acquire(conversationId: string): Promise<boolean> {
    const set = await this.redis.set(
      keyOf(conversationId),
      '1',
      'EX',
      TURN_LOCK_SECONDS,
      'NX',
    );
    return set === 'OK';
  }

  async release(conversationId: string): Promise<void> {
    await this.redis.del(keyOf(conversationId));
  }

  async isHeld(conversationId: string): Promise<boolean> {
    return (await this.redis.exists(keyOf(conversationId))) === 1;
  }
}
