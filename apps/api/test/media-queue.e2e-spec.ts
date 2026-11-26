import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MediaQueueService } from '../src/common/storage/media-queue.service.js';
import { MediaProcessor } from '../src/common/storage/processors/media.processor.js';
import { StorageModule } from '../src/common/storage/storage.module.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { AppConfigModule } from '../src/config/app-config.module.js';

/**
 * The real queue on the test Redis, as the worker runs it, with a fake
 * storage provider: a queued deletion reaches the provider exactly once.
 */
describe('Media queue (integration)', () => {
  let app: INestApplicationContext;
  const deleteAsset = vi.fn<(storageKey: string) => Promise<void>>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, StorageModule],
      providers: [MediaProcessor],
    })
      .overrideProvider(StorageService)
      .useValue({ deleteAsset })
      .compile();
    app = await moduleRef.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    deleteAsset.mockReset().mockResolvedValue(undefined);
  });

  it('deletes a queued asset in the worker', async () => {
    const storageKey = `realtia/test/properties/p/${crypto.randomUUID()}`;

    await app.get(MediaQueueService).enqueueAssetDeletion(storageKey, 'req-1');

    await vi.waitFor(
      () => expect(deleteAsset).toHaveBeenCalledWith(storageKey),
      {
        timeout: 10_000,
      },
    );
  });

  it('queues the same deletion only once', async () => {
    const storageKey = `realtia/test/properties/p/${crypto.randomUUID()}`;
    const queue = app.get(MediaQueueService);
    // Hold the first run so the second enqueue finds the job still queued.
    let release = (): void => undefined;
    deleteAsset.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );

    await queue.enqueueAssetDeletion(storageKey, null);
    await vi.waitFor(() => expect(deleteAsset).toHaveBeenCalledTimes(1));
    await queue.enqueueAssetDeletion(storageKey, null);
    release();

    // Give a duplicate job time to run if one had been queued.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(deleteAsset).toHaveBeenCalledTimes(1);
  });
});
