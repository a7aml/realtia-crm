import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AgentDashboardModule } from '../agent-dashboard/agent-dashboard.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { SearchModule } from '../search/search.module.js';
import { ActivitiesModule } from '../activities/activities.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { ViewingsModule } from '../viewings/viewings.module.js';
import { AccessModule } from '../access/access.module.js';
import { DealsModule } from '../deals/deals.module.js';
import { PendingActionsStore } from './pending-actions.store.js';
import { UsersModule } from '../users/users.module.js';
import { AssistantRepository } from './assistant.repository.js';
import { AssistantTurnLock } from './assistant-turn.lock.js';
import type { AssistantTool } from './tools/assistant-tool.js';
import { ASSISTANT_TOOLS, ToolRegistry } from './tools/tool-registry.js';
import { NameMatchRepository } from './tools/name-match.repository.js';
import { TOOL_CLASSES } from './tools/tool-list.js';
import { AssistantTurnRunner } from './turn/assistant-turn.runner.js';

/** The assistant's data, tools and turn loop; shared by the API and the worker. */
@Module({
  imports: [
    PrismaModule,
    UsersModule,
    NotificationsCoreModule,
    AgentDashboardModule,
    SearchModule,
    ViewingsModule,
    TasksModule,
    ActivitiesModule,
    DealsModule,
    AccessModule,
  ],
  providers: [
    AssistantRepository,
    AssistantTurnLock,
    PendingActionsStore,
    NameMatchRepository,
    ...TOOL_CLASSES,
    {
      provide: ASSISTANT_TOOLS,
      inject: [...TOOL_CLASSES],
      useFactory: (...tools: AssistantTool[]) => tools,
    },
    ToolRegistry,
    AssistantTurnRunner,
  ],
  exports: [
    AssistantRepository,
    AssistantTurnLock,
    AssistantTurnRunner,
    PendingActionsStore,
    ToolRegistry,
    NotificationsCoreModule,
  ],
})
export class AssistantCoreModule {}
