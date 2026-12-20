import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AgentDashboardModule } from '../agent-dashboard/agent-dashboard.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { SearchModule } from '../search/search.module.js';
import { UsersModule } from '../users/users.module.js';
import { AssistantRepository } from './assistant.repository.js';
import { AssistantTurnLock } from './assistant-turn.lock.js';
import type { AssistantTool } from './tools/assistant-tool.js';
import { FindRecordsTool } from './tools/find-records.tool.js';
import { GetMyDayTool } from './tools/get-my-day.tool.js';
import { ASSISTANT_TOOLS, ToolRegistry } from './tools/tool-registry.js';
import { AssistantTurnRunner } from './turn/assistant-turn.runner.js';

/** The tools: adding one means adding it here and in ai-assistant.md §2. */
const TOOLS = [GetMyDayTool, FindRecordsTool];

/** The assistant's data, tools and turn loop; shared by the API and the worker. */
@Module({
  imports: [
    PrismaModule,
    UsersModule,
    NotificationsCoreModule,
    AgentDashboardModule,
    SearchModule,
  ],
  providers: [
    AssistantRepository,
    AssistantTurnLock,
    ...TOOLS,
    {
      provide: ASSISTANT_TOOLS,
      inject: TOOLS,
      useFactory: (...tools: AssistantTool[]) => tools,
    },
    ToolRegistry,
    AssistantTurnRunner,
  ],
  exports: [AssistantRepository, AssistantTurnLock, AssistantTurnRunner],
})
export class AssistantCoreModule {}
