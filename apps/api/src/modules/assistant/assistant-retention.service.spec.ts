import type { AssistantRepository } from './assistant.repository.js';
import { AssistantRetention } from './assistant-retention.service.js';

describe('AssistantRetention', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  const cutoff = new Date('2026-12-01T00:00:00Z');

  it('deletes steps older than 30 days in batches, then empty conversations', async () => {
    const deleteMessagesBefore = vi
      .fn()
      .mockResolvedValueOnce(5_000)
      .mockResolvedValueOnce(12);
    const deleteEmptyConversationsBefore = vi.fn().mockResolvedValue(4);
    const retention = new AssistantRetention({
      deleteMessagesBefore,
      deleteEmptyConversationsBefore,
    } as unknown as AssistantRepository);

    await expect(retention.run(now)).resolves.toEqual({
      messages: 5_012,
      conversations: 4,
    });
    expect(deleteMessagesBefore).toHaveBeenCalledTimes(2);
    expect(deleteMessagesBefore).toHaveBeenCalledWith(cutoff, 5_000);
    expect(deleteEmptyConversationsBefore).toHaveBeenCalledWith(cutoff);
  });
});
