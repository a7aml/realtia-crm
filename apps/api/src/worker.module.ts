import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { buildLoggerParams } from './common/logger/logger.config.js';
import { MediaProcessor } from './common/storage/processors/media.processor.js';
import { CacheModule } from './common/cache/cache.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { AiModule } from './common/ai/ai.module.js';
import { StorageModule } from './common/storage/storage.module.js';
import { ExportsJobsModule } from './modules/exports/exports-jobs.module.js';
import { PrivacyJobsModule } from './modules/privacy/privacy-jobs.module.js';
import { AssistantJobsModule } from './modules/assistant/assistant-jobs.module.js';
import { PipelineJobsModule } from './modules/pipeline-jobs/pipeline-jobs.module.js';
import { AppConfigModule } from './config/app-config.module.js';
import { AppConfigService } from './config/app-config.service.js';

/** The worker process: queue processors only, no HTTP (scalability rules §1). */
@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        buildLoggerParams({
          service: 'worker',
          nodeEnv: config.nodeEnv,
          logLevel: config.logLevel,
          appVersion: config.appVersion,
        }),
    }),
    // Settings are read through the cache (agency-settings.md §4).
    RedisModule,
    CacheModule,
    StorageModule,
    AiModule,
    PipelineJobsModule,
    ExportsJobsModule,
    PrivacyJobsModule,
    AssistantJobsModule,
  ],
  providers: [MediaProcessor],
})
export class WorkerModule {}
