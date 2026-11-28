import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { EXPORTS_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { ExportsCoreModule } from './exports-core.module.js';
import { ExportsProcessor } from './exports.processor.js';
import { ExportsScheduler } from './exports.scheduler.js';

/** The worker's export jobs: building CSVs and the daily cleanup. */
@Module({
  imports: [
    QueuesModule,
    BullModule.registerQueue({ name: EXPORTS_QUEUE }),
    ExportsCoreModule,
  ],
  providers: [ExportsProcessor, ExportsScheduler],
})
export class ExportsJobsModule {}
