import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { MEDIA_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { CloudinaryStorageAdapter } from './cloudinary-storage.adapter.js';
import { MediaQueueService } from './media-queue.service.js';
import { StorageService } from './storage.service.js';

/**
 * File storage for the API and the worker. Swapping provider means changing
 * `useClass` here only; business code injects `StorageService`.
 */
@Global()
@Module({
  imports: [QueuesModule, BullModule.registerQueue({ name: MEDIA_QUEUE })],
  providers: [
    { provide: StorageService, useClass: CloudinaryStorageAdapter },
    MediaQueueService,
  ],
  exports: [StorageService, MediaQueueService],
})
export class StorageModule {}
