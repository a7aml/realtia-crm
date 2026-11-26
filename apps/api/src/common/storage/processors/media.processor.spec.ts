import type { Job } from 'bullmq';
import { MediaJobName } from '../../../queues/queue.constants.js';
import type { StorageService } from '../storage.service.js';
import { MediaProcessor } from './media.processor.js';

const job = (name: string, data: unknown) =>
  ({ id: '1', name, data }) as Job<unknown>;

describe('MediaProcessor', () => {
  let deleteAsset: ReturnType<typeof vi.fn>;
  let processor: MediaProcessor;

  beforeEach(() => {
    deleteAsset = vi.fn().mockResolvedValue(undefined);
    processor = new MediaProcessor({
      deleteAsset,
    } as unknown as StorageService);
  });

  it('deletes the asset named in the job', async () => {
    await processor.process(
      job(MediaJobName.DELETE_ASSET, {
        storageKey: 'realtia/test/x',
        meta: { correlationId: 'req-1' },
      }),
    );
    expect(deleteAsset).toHaveBeenCalledWith('realtia/test/x');
  });

  it('fails the job when the storage call fails, so BullMQ retries it', async () => {
    deleteAsset.mockRejectedValue(new Error('timeout'));
    await expect(
      processor.process(
        job(MediaJobName.DELETE_ASSET, { storageKey: 'x', meta: {} }),
      ),
    ).rejects.toThrow('timeout');
  });

  it.each([null, {}, { storageKey: '' }, { storageKey: 42 }])(
    'refuses invalid job data %j',
    async (data) => {
      await expect(
        processor.process(job(MediaJobName.DELETE_ASSET, data)),
      ).rejects.toThrow(/Invalid delete-asset job data/);
      expect(deleteAsset).not.toHaveBeenCalled();
    },
  );

  it('refuses unknown job names', async () => {
    await expect(processor.process(job('resize', {}))).rejects.toThrow(
      /Unknown media job/,
    );
  });
});
