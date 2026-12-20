import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ASSISTANT_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { AgentsModule } from '../agents/agents.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AssistantActionsController } from './assistant-actions.controller.js';
import { AssistantAdminController } from './assistant-admin.controller.js';
import { AssistantAdminService } from './assistant-admin.service.js';
import { AssistantActionsService } from './assistant-actions.service.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantCoreModule } from './assistant-core.module.js';
import { AssistantRateLimitGuard } from './assistant-rate-limit.guard.js';
import { AssistantService } from './assistant.service.js';

/** The agent's assistant endpoints (API only). */
@Module({
  imports: [
    AssistantCoreModule,
    AgentsModule,
    AuditModule,
    QueuesModule,
    BullModule.registerQueue({ name: ASSISTANT_QUEUE }),
  ],
  controllers: [
    AssistantController,
    AssistantActionsController,
    AssistantAdminController,
  ],
  providers: [
    AssistantService,
    AssistantActionsService,
    AssistantAdminService,
    AssistantRateLimitGuard,
  ],
})
export class AssistantModule {}
