import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service.js';
import { DEFAULT_JOB_OPTIONS } from './queue.constants.js';

/**
 * BullMQ on the shared Redis. Keys use the same `realtia:<env>:` namespace
 * as the cache, so environments sharing one Redis never collide.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        // BullMQ workers need maxRetriesPerRequest: null (blocking commands).
        connection: { url: config.redisUrl, maxRetriesPerRequest: null },
        prefix: `realtia:${config.nodeEnv}:bull`,
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
    }),
  ],
})
export class QueuesModule {}
