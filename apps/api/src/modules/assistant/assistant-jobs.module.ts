import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ASSISTANT_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AssistantCoreModule } from './assistant-core.module.js';
import { AssistantRetention } from './assistant-retention.service.js';
import { AssistantScheduler } from './assistant.scheduler.js';
import { AssistantProcessor } from './processors/assistant.processor.js';

/** The worker's side: runs assistant turns and the daily 30-day cleanup. */
@Module({
  imports: [
    AssistantCoreModule,
    QueuesModule,
    BullModule.registerQueue({ name: ASSISTANT_QUEUE }),
  ],
  providers: [AssistantProcessor, AssistantRetention, AssistantScheduler],
})
export class AssistantJobsModule {}
