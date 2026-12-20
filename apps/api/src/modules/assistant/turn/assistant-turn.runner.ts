import { Injectable, Logger } from '@nestjs/common';
import {
  type AiMessage,
  AiService,
  AiServiceError,
  type AiToolCall,
} from '../../../common/ai/ai.service.js';
import type { AuthUser } from '../../../common/auth/auth-user.js';
import { toLocalDateTime } from '../../../common/time/local-date-time.js';
import { AppConfigService } from '../../../config/app-config.service.js';
import {
  AssistantRole,
  AuditSource,
  type Prisma,
  UserRole,
} from '../../../generated/prisma/client.js';
import type { RunTurnJobData } from '../../../queues/queue.constants.js';
import { NotificationSignals } from '../../notifications/notification-signals.js';
import { UsersService } from '../../users/users.service.js';
import { AssistantRepository } from '../assistant.repository.js';
import { AssistantTurnLock } from '../assistant-turn.lock.js';
import {
  AWAITING_CONFIRMATION,
  HISTORY_LIMIT,
  MAX_TOOL_STEPS,
  STEP_LIMIT_REPLY,
  UNAVAILABLE_REPLY,
} from '../assistant.types.js';
import {
  type AssistantTool,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from '../tools/assistant-tool.js';
import { PendingActionsStore } from '../pending-actions.store.js';
import { ToolRegistry } from '../tools/tool-registry.js';
import { toAiHistory, toolResultText } from './history.js';

interface Turn {
  conversationId: string;
  correlationId: string | null;
  messages: AiMessage[];
  seenIds: Set<string>;
  context: ToolContext;
}

/**
 * Answers the agent's newest message (ADR 0011): asks the AI service for a
 * step, runs a proposed tool through the registry, and repeats up to
 * MAX_TOOL_STEPS times. Every step is saved as it happens. Never throws for
 * a model or tool failure: the agent sees a reply either way.
 */
@Injectable()
export class AssistantTurnRunner {
  private readonly logger = new Logger(AssistantTurnRunner.name);

  constructor(
    private readonly conversations: AssistantRepository,
    private readonly tools: ToolRegistry,
    private readonly ai: AiService,
    private readonly users: UsersService,
    private readonly config: AppConfigService,
    private readonly lock: AssistantTurnLock,
    private readonly signals: NotificationSignals,
    private readonly pending: PendingActionsStore,
  ) {}

  async run(job: RunTurnJobData): Promise<void> {
    try {
      const turn = await this.start(job);
      if (turn) await this.loop(turn);
    } finally {
      await this.lock.release(job.conversationId);
      await this.signals.changed(job.userId, 'assistant');
    }
  }

  /** Null when the agent may no longer use the assistant. */
  private async start(job: RunTurnJobData): Promise<Turn | null> {
    const user = await this.users.findActiveById(job.userId);
    const conversation =
      user && (await this.conversations.findOwn(job.conversationId, user.id));
    if (!user || !conversation || !isAllowed(user)) {
      this.logger.warn(
        { conversationId: job.conversationId },
        'Assistant turn skipped',
      );
      return null;
    }
    const [rows, seenIds] = await Promise.all([
      this.conversations.messages(conversation.id, HISTORY_LIMIT),
      this.conversations.seenIds(conversation.id),
    ]);
    return {
      conversationId: conversation.id,
      correlationId: job.meta.correlationId,
      messages: toAiHistory(rows),
      seenIds,
      context: {
        user,
        timeZone: this.config.agency.timeZone,
        request: {
          actorId: user.id,
          requestId: job.meta.correlationId,
          ipAddress: job.ipAddress,
          source: AuditSource.AI_ASSISTANT,
        },
      },
    };
  }

  private async loop(turn: Turn): Promise<void> {
    for (let step = 0; step < MAX_TOOL_STEPS; step += 1) {
      const result = await this.ask(turn);
      if (result === null) return this.reply(turn, UNAVAILABLE_REPLY);
      if (result.type === 'reply') return this.reply(turn, result.text);
      const waitsForAgent = await this.runTool(turn, result.calls[0]);
      // A confirm card ends the turn until the agent answers it (§3).
      if (waitsForAgent) return;
    }
    await this.reply(turn, STEP_LIMIT_REPLY);
  }

  private async ask(turn: Turn) {
    try {
      return await this.ai.turn(
        {
          localNow: `${toLocalDateTime(new Date(), turn.context.timeZone)}:00`,
          timeZone: turn.context.timeZone,
          messages: turn.messages,
          tools: this.tools.specs(),
        },
        turn.correlationId,
      );
    } catch (error) {
      if (!(error instanceof AiServiceError)) throw error;
      this.logger.warn({ failure: error.failure }, 'Assistant turn failed');
      return null;
    }
  }

  /** True when the step is a card waiting for the agent's Confirm. */
  private async runTool(turn: Turn, call: AiToolCall): Promise<boolean> {
    await this.conversations.addMessage({
      conversationId: turn.conversationId,
      role: AssistantRole.ASSISTANT,
      toolCallId: call.id,
      toolName: call.name,
      toolArguments: call.arguments as Prisma.InputJsonValue,
    });
    const checked = this.tools.check(call, turn.seenIds);
    const { outcome, waitsForAgent } =
      'refusal' in checked
        ? { outcome: checked.refusal, waitsForAgent: false }
        : await this.outcomeOf(turn, checked.tool, checked.args);
    await this.conversations.addMessage({
      conversationId: turn.conversationId,
      role: AssistantRole.TOOL,
      toolCallId: call.id,
      toolName: call.name,
      toolResult: outcome.result as Prisma.InputJsonValue,
      referencedIds: outcome.referencedIds,
    });
    for (const id of outcome.referencedIds) turn.seenIds.add(id);
    turn.messages.push(
      {
        role: 'assistant',
        content: null,
        tool_calls: [call],
      },
      {
        role: 'tool',
        tool_call_id: call.id,
        content: toolResultText(outcome.result),
      },
    );
    this.logger.log(
      { tool: call.name, ok: !('error' in outcome.result), waitsForAgent },
      'Assistant tool step',
    );
    return waitsForAgent;
  }

  /** Runs the tool, or parks a CONFIRM tool's prepared action (ADR 0011). */
  private async outcomeOf(
    turn: Turn,
    tool: AssistantTool,
    args: object,
  ): Promise<{ outcome: ToolOutcome; waitsForAgent: boolean }> {
    if (tool.risk !== ToolRisk.CONFIRM) {
      const outcome = await this.tools.execute(tool, args, turn.context);
      return { outcome, waitsForAgent: false };
    }
    const prepared = await this.tools.prepare(tool, args, turn.context);
    if ('refusal' in prepared) {
      return { outcome: prepared.refusal, waitsForAgent: false };
    }
    const actionId = await this.pending.create(turn.context.user.id, {
      conversationId: turn.conversationId,
      tool: tool.definition.name,
      args: prepared.args as Record<string, unknown>,
      referencedIds: prepared.referencedIds,
      createdAt: new Date().toISOString(),
    });
    return {
      outcome: {
        result: {
          status: AWAITING_CONFIRMATION,
          action_id: actionId,
          summary: prepared.summary,
          message:
            'Shown to the agent with Confirm and Cancel. Do not call it again.',
        },
        referencedIds: prepared.referencedIds,
      },
      waitsForAgent: true,
    };
  }

  private async reply(turn: Turn, text: string): Promise<void> {
    await this.conversations.addMessage({
      conversationId: turn.conversationId,
      role: AssistantRole.ASSISTANT,
      content: text,
    });
  }
}

/** ai-assistant.md §1: agents only, never during a forced password change. */
function isAllowed(user: AuthUser): boolean {
  return user.role === UserRole.AGENT && !user.mustChangePassword;
}
