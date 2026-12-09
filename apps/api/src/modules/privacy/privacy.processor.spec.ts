import type { Job } from 'bullmq';
import type { StorageService } from '../../common/storage/storage.service.js';
import { PrivacyJobName } from '../../queues/queue.constants.js';
import type { PrivacyCopyBuilder } from './privacy-copy.builder.js';
import type { PrivacyMaintenance } from './privacy-maintenance.service.js';
import { PrivacyProcessor } from './privacy.processor.js';

const job = (name: string, data: unknown, attemptsMade = 0) =>
  ({ name, data, attemptsMade, opts: { attempts: 5 } }) as Job<unknown>;

describe('PrivacyProcessor', () => {
  const builder = { build: vi.fn() };
  const maintenance = { run: vi.fn() };
  const storage = { deletePrivateDocument: vi.fn() };
  const processor = new PrivacyProcessor(
    builder as unknown as PrivacyCopyBuilder,
    maintenance as unknown as PrivacyMaintenance,
    storage as unknown as StorageService,
  );

  beforeEach(() => vi.resetAllMocks());

  it('builds a copy, marking only the last attempt as final', async () => {
    builder.build.mockResolvedValue('READY');
    await processor.process(
      job(PrivacyJobName.BUILD_COPY, {
        requestId: 'r1',
        meta: { correlationId: 'c1' },
      }),
    );
    await processor.process(
      job(PrivacyJobName.BUILD_COPY, { requestId: 'r1', meta: {} }, 4),
    );
    expect(builder.build.mock.calls).toEqual([
      ['r1', false, 'c1'],
      ['r1', true, null],
    ]);
  });

  it('deletes every file of an erasure', async () => {
    const count = await processor.process(
      job(PrivacyJobName.DELETE_FILES, { storageKeys: ['a', 'b'], meta: {} }),
    );
    expect(count).toBe(2);
    expect(storage.deletePrivateDocument.mock.calls).toEqual([['a'], ['b']]);
  });

  it('refuses bad job data and unknown jobs', async () => {
    await expect(
      processor.process(job(PrivacyJobName.BUILD_COPY, null)),
    ).rejects.toThrow('Invalid privacy copy job data');
    await expect(
      processor.process(job(PrivacyJobName.DELETE_FILES, { storageKeys: 'a' })),
    ).rejects.toThrow('Invalid privacy delete job data');
    await expect(processor.process(job('other', {}))).rejects.toThrow(
      'Unknown privacy job: other',
    );
  });
});
