import type { Job } from 'bullmq';
import { AssistantJobName } from '../../../queues/queue.constants.js';
import type { AssistantRetention } from '../assistant-retention.service.js';
import type { AssistantTurnRunner } from '../turn/assistant-turn.runner.js';
import { AssistantProcessor } from './assistant.processor.js';

const ID = '0190a0b0-0000-7000-8000-000000000001';
const job = (name: string, data: unknown) =>
  ({ id: '1', name, data }) as Job<unknown>;

describe('AssistantProcessor', () => {
  const run = vi.fn().mockResolvedValue(undefined);
  const cleanup = vi.fn().mockResolvedValue({ messages: 3, conversations: 1 });
  const processor = new AssistantProcessor(
    { run } as unknown as AssistantTurnRunner,
    { run: cleanup } as unknown as AssistantRetention,
  );

  it('runs the daily cleanup', async () => {
    await processor.process(job(AssistantJobName.CLEANUP, {}));
    expect(cleanup).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
  });

  it('runs the turn named in the job', async () => {
    const data = {
      conversationId: ID,
      userId: ID,
      ipAddress: null,
      meta: { correlationId: 'req-1' },
    };
    await processor.process(job(AssistantJobName.RUN_TURN, data));
    expect(run).toHaveBeenCalledWith(data);
  });

  it.each([
    null,
    {},
    { conversationId: 'x', userId: ID, ipAddress: null, meta: {} },
    { conversationId: ID, userId: ID, ipAddress: 7, meta: {} },
  ])('refuses invalid job data %j', async (data) => {
    run.mockClear();
    await expect(
      processor.process(job(AssistantJobName.RUN_TURN, data)),
    ).rejects.toThrow(/Invalid run-turn job data/);
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses unknown job names', async () => {
    await expect(processor.process(job('other', {}))).rejects.toThrow(
      /Unknown assistant job/,
    );
  });
});
