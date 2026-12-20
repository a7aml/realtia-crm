import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AssistantAdminService } from './assistant-admin.service.js';
import {
  ConversationDetailDto,
  ConversationPageDto,
  ListConversationsQueryDto,
} from './dto/assistant.dto.js';

const AgentId = () => Param('agentId', new ParseUUIDPipe({ version: '7' }));

/** An agent's assistant conversations, read only (ai-assistant.md §6). */
@ApiTags('assistant')
@Roles(UserRole.ADMIN)
@Controller('admin/agents/:agentId/assistant-conversations')
export class AssistantAdminController {
  constructor(private readonly admin: AssistantAdminService) {}

  @Get()
  @ApiOkResponse({ type: ConversationPageDto })
  list(
    @AgentId() agentId: string,
    @Query() query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    return this.admin.list(agentId, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: ConversationDetailDto })
  get(
    @AgentId() agentId: string,
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @ReqContext() context: RequestContext,
  ): Promise<ConversationDetailDto> {
    return this.admin.get(agentId, id, context);
  }
}
