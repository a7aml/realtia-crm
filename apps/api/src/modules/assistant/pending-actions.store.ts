import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../common/redis/redis.constants.js';

/** ai-assistant.md §4: a card can be confirmed for 5 minutes, once. */
export const PENDING_ACTION_SECONDS = 300;

export interface PendingAction {
  conversationId: string;
  tool: string;
  /** The prepared arguments: exactly what runs on Confirm. */
  args: Record<string, unknown>;
  referencedIds: string[];
  createdAt: string;
}

// Under the agent's id: another user's id never names a key.
const keyOf = (userId: string, actionId: string) =>
  `assistant:pending:${userId}:${actionId}`;

/** Actions waiting for the agent's Confirm button (ADR 0011). */
@Injectable()
export class PendingActionsStore {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async create(userId: string, action: PendingAction): Promise<string> {
    const actionId = randomUUID();
    await this.redis.set(
      keyOf(userId, actionId),
      JSON.stringify(action),
      'EX',
      PENDING_ACTION_SECONDS,
    );
    return actionId;
  }

  async peek(userId: string, actionId: string): Promise<PendingAction | null> {
    return parse(await this.redis.get(keyOf(userId, actionId)));
  }

  /** Takes the action atomically, so it runs once even if confirmed twice. */
  async claim(userId: string, actionId: string): Promise<PendingAction | null> {
    return parse(await this.redis.getdel(keyOf(userId, actionId)));
  }

  async isPending(userId: string, actionId: string): Promise<boolean> {
    return (await this.redis.exists(keyOf(userId, actionId))) === 1;
  }
}

function parse(raw: string | null): PendingAction | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingAction;
  } catch {
    return null;
  }
}
