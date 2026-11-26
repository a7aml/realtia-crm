import type { Queue } from 'bullmq';
import { MediaJobName } from '../../queues/queue.constants.js';
import { MediaQueueService } from './media-queue.service.js';

describe('MediaQueueService', () => {
  it('queues one deletion job per storage key, with the request id', async () => {
    const add = vi.fn().mockResolvedValue(undefined);
    const service = new MediaQueueService({ add } as unknown as Queue);

    await service.enqueueAssetDeletion('realtia/test/properties/p/a', 'req-1');

    expect(add).toHaveBeenCalledWith(
      MediaJobName.DELETE_ASSET,
      {
        storageKey: 'realtia/test/properties/p/a',
        meta: { correlationId: 'req-1' },
      },
      { jobId: 'delete-asset-realtia/test/properties/p/a' },
    );
  });

  it('keeps ":" out of job ids, which BullMQ refuses', async () => {
    const add = vi.fn().mockResolvedValue(undefined);
    const service = new MediaQueueService({ add } as unknown as Queue);

    await service.enqueueAssetDeletion('a:b', null);

    expect(add.mock.calls[0][2]).toEqual({ jobId: 'delete-asset-a_b' });
  });
});
