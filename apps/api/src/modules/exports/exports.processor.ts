import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  type BuildExportJobData,
  EXPORTS_QUEUE,
  ExportJobName,
} from '../../queues/queue.constants.js';
import { ExportBuilder } from './export-builder.service.js';
import { ExportCleanup } from './export-cleanup.service.js';

/**
 * Export jobs (worker only). Two at a time: each streams at most 100,000
 * rows, so a few users exporting at once do not wait on each other.
 */
@Processor(EXPORTS_QUEUE, { concurrency: 2 })
export class ExportsProcessor extends WorkerHost {
  constructor(
    private readonly builder: ExportBuilder,
    private readonly cleanup: ExportCleanup,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<number> {
    switch (job.name) {
      case ExportJobName.BUILD: {
        const data = job.data as Partial<BuildExportJobData> | null;
        if (typeof data?.exportId !== 'string') {
          throw new Error('Invalid export job data');
        }
        const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
        const outcome = await this.builder.build(data.exportId, lastAttempt);
        return outcome.status === 'READY' ? outcome.rowCount : 0;
      }
      case ExportJobName.CLEANUP:
        return this.cleanup.run(new Date());
      default:
        throw new Error(`Unknown export job: ${job.name}`);
    }
  }
}
