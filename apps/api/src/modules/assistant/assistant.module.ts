import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ASSISTANT_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AssistantActionsController } from './assistant-actions.controller.js';
import { AssistantActionsService } from './assistant-actions.service.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantCoreModule } from './assistant-core.module.js';
import { AssistantRateLimitGuard } from './assistant-rate-limit.guard.js';
import { AssistantService } from './assistant.service.js';

/** The agent's assistant endpoints (API only). */
@Module({
  imports: [
    AssistantCoreModule,
    QueuesModule,
    BullModule.registerQueue({ name: ASSISTANT_QUEUE }),
  ],
  controllers: [AssistantController, AssistantActionsController],
  providers: [
    AssistantService,
    AssistantActionsService,
    AssistantRateLimitGuard,
  ],
})
export class AssistantModule {}
