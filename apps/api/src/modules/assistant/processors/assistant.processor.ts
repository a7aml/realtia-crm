import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  ASSISTANT_QUEUE,
  AssistantJobName,
  type RunTurnJobData,
} from '../../../queues/queue.constants.js';
import { AssistantRetention } from '../assistant-retention.service.js';
import { AssistantTurnRunner } from '../turn/assistant-turn.runner.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRunTurn(data: unknown): data is RunTurnJobData {
  if (!data || typeof data !== 'object') return false;
  const job = data as Record<string, unknown>;
  return (
    typeof job.conversationId === 'string' &&
    UUID.test(job.conversationId) &&
    typeof job.userId === 'string' &&
    UUID.test(job.userId) &&
    (job.ipAddress === null || typeof job.ipAddress === 'string') &&
    typeof job.meta === 'object' &&
    job.meta !== null
  );
}

/** Answers queued assistant messages, a few at a time, and runs the daily cleanup (ADR 0011). */
@Processor(ASSISTANT_QUEUE, { concurrency: 4 })
export class AssistantProcessor extends WorkerHost {
  private readonly logger = new Logger(AssistantProcessor.name);

  constructor(
    private readonly runner: AssistantTurnRunner,
    private readonly retention: AssistantRetention,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<void> {
    if (job.name === AssistantJobName.CLEANUP) {
      const deleted = await this.retention.run(new Date());
      this.logger.log({ jobId: job.id, ...deleted }, 'Assistant cleanup done');
      return;
    }
    if (job.name !== AssistantJobName.RUN_TURN) {
      throw new Error(`Unknown assistant job "${job.name}"`);
    }
    if (!isRunTurn(job.data)) {
      throw new Error('Invalid run-turn job data');
    }
    this.logger.log(
      { jobId: job.id, correlationId: job.data.meta.correlationId },
      'Assistant turn started',
    );
    await this.runner.run(job.data);
  }
}
