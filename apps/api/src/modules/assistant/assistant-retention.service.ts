import { Injectable } from '@nestjs/common';
import { AssistantRepository } from './assistant.repository.js';
import { RETENTION_DAYS } from './assistant.types.js';

const DAY_MS = 86_400_000;
const BATCH = 5_000;

/**
 * ai-assistant.md §6: every step is kept 30 days, then deleted; a
 * conversation with nothing left goes too. In batches, so a backlog never
 * holds a long lock. Idempotent: a second run finds nothing.
 */
@Injectable()
export class AssistantRetention {
  constructor(private readonly conversations: AssistantRepository) {}

  async run(now: Date): Promise<{ messages: number; conversations: number }> {
    const before = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
    let messages = 0;
    for (;;) {
      const count = await this.conversations.deleteMessagesBefore(
        before,
        BATCH,
      );
      messages += count;
      if (count < BATCH) break;
    }
    const conversations =
      await this.conversations.deleteEmptyConversationsBefore(before);
    return { messages, conversations };
  }
}
