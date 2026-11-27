import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  PIPELINE_QUEUE,
  PipelineJobName,
} from '../../queues/queue.constants.js';
import {
  changedCount,
  ContractLifecycleService,
} from '../contracts/contract-lifecycle.service.js';
import { OfferExpiryService } from '../offers/offer-expiry.service.js';

/**
 * Scheduled pipeline jobs (worker process only). One at a time: each job
 * sweeps the whole table and is idempotent, so overlap would only waste work.
 */
@Processor(PIPELINE_QUEUE, { concurrency: 1 })
export class PipelineProcessor extends WorkerHost {
  constructor(
    private readonly offers: OfferExpiryService,
    private readonly contracts: ContractLifecycleService,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<number> {
    const correlationId = job.id ?? null;
    switch (job.name) {
      case PipelineJobName.EXPIRE_OFFERS:
        return this.offers.expireDue(new Date(), correlationId);
      case PipelineJobName.CONTRACT_LIFECYCLE: {
        const result = await this.contracts.run(new Date(), correlationId);
        return changedCount(result);
      }
      default:
        throw new Error(`Unknown pipeline job: ${job.name}`);
    }
  }
}
