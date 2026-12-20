import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  AssistantRole,
  AuditSource,
  type Prisma,
} from '../../generated/prisma/client.js';
import { NotificationSignals } from '../notifications/notification-signals.js';
import { assistantErrors } from './assistant.errors.js';
import { AssistantRepository } from './assistant.repository.js';
import { AssistantService } from './assistant.service.js';
import { AssistantTurnLock } from './assistant-turn.lock.js';
import type { ConversationDetailDto } from './dto/assistant.dto.js';
import {
  type PendingAction,
  PendingActionsStore,
} from './pending-actions.store.js';
import type { ToolOutcome } from './tools/assistant-tool.js';
import { ToolRegistry } from './tools/tool-registry.js';

const CANCELLED_REPLY = 'Cancelled. Nothing was changed.';

/**
 * The agent's Confirm and Cancel on a card (ai-assistant.md §4). Confirm
 * runs exactly the stored, prepared arguments, once; the model is not
 * asked again in between. The owning module still checks access, state and
 * version, so a record changed meanwhile is refused.
 */
@Injectable()
export class AssistantActionsService {
  constructor(
    private readonly pending: PendingActionsStore,
    private readonly lock: AssistantTurnLock,
    private readonly tools: ToolRegistry,
    private readonly conversations: AssistantRepository,
    private readonly assistant: AssistantService,
    private readonly config: AppConfigService,
    private readonly signals: NotificationSignals,
  ) {}

  async confirm(
    user: AuthUser,
    actionId: string,
    context: RequestContext,
  ): Promise<ConversationDetailDto> {
    return this.resolve(user, actionId, async (action) => {
      const tool = this.tools.find(action.tool);
      if (!tool) throw assistantErrors.actionNotFound();
      const outcome = await this.tools.execute(tool, action.args, {
        user,
        timeZone: this.config.agency.timeZone,
        request: { ...context, source: AuditSource.AI_ASSISTANT },
      });
      await this.record(action, sentenceOf(outcome), outcome);
    });
  }

  async cancel(
    user: AuthUser,
    actionId: string,
  ): Promise<ConversationDetailDto> {
    return this.resolve(user, actionId, (action) =>
      this.record(action, CANCELLED_REPLY, {
        result: { cancelled: true },
        referencedIds: [],
      }),
    );
  }

  /** Holds the conversation, takes the card once, then shows the result. */
  private async resolve(
    user: AuthUser,
    actionId: string,
    handle: (action: PendingAction) => Promise<void>,
  ): Promise<ConversationDetailDto> {
    const peeked = await this.pending.peek(user.id, actionId);
    if (!peeked) throw assistantErrors.actionNotFound();
    if (!(await this.lock.acquire(peeked.conversationId))) {
      throw assistantErrors.turnInProgress();
    }
    try {
      const action = await this.pending.claim(user.id, actionId);
      if (!action) throw assistantErrors.actionNotFound();
      await handle(action);
    } finally {
      await this.lock.release(peeked.conversationId);
    }
    await this.signals.changed(user.id, 'assistant');
    return this.assistant.get(user, peeked.conversationId);
  }

  /** The outcome as a step, so the model knows what happened next turn. */
  private record(
    action: PendingAction,
    content: string,
    outcome: ToolOutcome,
  ): Promise<void> {
    return this.conversations.addMessage({
      conversationId: action.conversationId,
      role: AssistantRole.ASSISTANT,
      content,
      toolName: action.tool,
      toolResult: outcome.result as Prisma.InputJsonValue,
      referencedIds: outcome.referencedIds,
    });
  }
}

function sentenceOf(outcome: ToolOutcome): string {
  const { error, done } = outcome.result as {
    error?: { message?: string };
    done?: string;
  };
  return error
    ? `Not done: ${error.message ?? 'refused'}`
    : `Confirmed: ${done ?? 'done'}.`;
}
