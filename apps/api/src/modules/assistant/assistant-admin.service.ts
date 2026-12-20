import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AgentsService } from '../agents/agents.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AssistantService } from './assistant.service.js';
import type {
  ConversationDetailDto,
  ConversationPageDto,
  ListConversationsQueryDto,
} from './dto/assistant.dto.js';

const ENTITY = 'AssistantConversation';

/**
 * ai-assistant.md §6: admins read an agent's conversations, read only.
 * Every opening of one is audited; the list is not (titles only).
 */
@Injectable()
export class AssistantAdminService {
  constructor(
    private readonly agents: AgentsService,
    private readonly assistant: AssistantService,
    private readonly audit: AuditService,
  ) {}

  async list(
    agentId: string,
    query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    const agent = await this.agents.find(agentId);
    return this.assistant.listFor(agent.id, query);
  }

  async get(
    agentId: string,
    conversationId: string,
    context: RequestContext,
  ): Promise<ConversationDetailDto> {
    const agent = await this.agents.find(agentId);
    const detail = await this.assistant.getFor(agent.id, conversationId);
    await this.audit.record(context, {
      action: 'assistant_conversation.viewed',
      entityType: ENTITY,
      entityId: conversationId,
      after: { agentId: agent.id },
    });
    return detail;
  }
}
