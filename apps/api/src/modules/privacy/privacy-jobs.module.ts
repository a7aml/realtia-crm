import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PRIVACY_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { PrivacyCoreModule } from './privacy-core.module.js';
import { PrivacyProcessor } from './privacy.processor.js';
import { PrivacyScheduler } from './privacy.scheduler.js';

/** The worker's privacy jobs: copies, file deletion, the daily upkeep. */
@Module({
  imports: [
    QueuesModule,
    BullModule.registerQueue({ name: PRIVACY_QUEUE }),
    PrivacyCoreModule,
  ],
  providers: [PrivacyProcessor, PrivacyScheduler],
})
export class PrivacyJobsModule {}
