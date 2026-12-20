import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  ASSISTANT_JOB_OPTIONS,
  ASSISTANT_QUEUE,
  AssistantJobName,
  type RunTurnJobData,
} from '../../queues/queue.constants.js';
import { assistantErrors } from './assistant.errors.js';
import {
  confirmActionId,
  toConversation,
  toMessage,
} from './assistant.mapper.js';
import { PendingActionsStore } from './pending-actions.store.js';
import {
  AssistantRepository,
  type MessageRow,
} from './assistant.repository.js';
import { AssistantTurnLock } from './assistant-turn.lock.js';
import {
  HISTORY_LIMIT,
  RETENTION_DAYS,
  TITLE_LENGTH,
} from './assistant.types.js';
import type {
  ConversationDetailDto,
  ConversationDto,
  ConversationPageDto,
  ListConversationsQueryDto,
} from './dto/assistant.dto.js';

const DAY_MS = 86_400_000;
/** The panel shows this many steps of one conversation at most. */
const SHOWN_MESSAGES = HISTORY_LIMIT * 5;

/**
 * The agent's side of the assistant (ai-assistant.md §9): their own
 * conversations only. Sending saves the message and queues the turn; the
 * worker answers it and the socket tells the tab (ADR 0011).
 */
@Injectable()
export class AssistantService {
  constructor(
    private readonly conversations: AssistantRepository,
    private readonly lock: AssistantTurnLock,
    private readonly pending: PendingActionsStore,
    @InjectQueue(ASSISTANT_QUEUE) private readonly queue: Queue,
  ) {}

  async start(
    user: AuthUser,
    content: string,
    context: RequestContext,
  ): Promise<ConversationDto> {
    const conversation = await this.conversations.createConversation(
      user.id,
      content.slice(0, TITLE_LENGTH),
      content,
    );
    await this.lock.acquire(conversation.id);
    try {
      await this.enqueue(conversation.id, user, context);
    } catch (error) {
      await this.lock.release(conversation.id);
      throw error;
    }
    return toConversation(conversation, true);
  }

  async send(
    user: AuthUser,
    conversationId: string,
    content: string,
    context: RequestContext,
  ): Promise<ConversationDto> {
    const conversation = await this.own(user.id, conversationId);
    if (!(await this.lock.acquire(conversation.id))) {
      throw assistantErrors.turnInProgress();
    }
    try {
      await this.conversations.addUserMessage(conversation.id, content);
      await this.enqueue(conversation.id, user, context);
    } catch (error) {
      await this.lock.release(conversation.id);
      throw error;
    }
    return toConversation(conversation, true);
  }

  list(
    user: AuthUser,
    query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    return this.listFor(user.id, query);
  }

  get(user: AuthUser, id: string): Promise<ConversationDetailDto> {
    return this.getFor(user.id, id);
  }

  /** One agent's conversations of the last 30 days (also for admins). */
  async listFor(
    userId: string,
    query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    const { rows, total } = await this.conversations.listOwn(
      userId,
      new Date(Date.now() - RETENTION_DAYS * DAY_MS),
      { skip: (query.page - 1) * query.pageSize, take: query.pageSize },
    );
    const items = await Promise.all(
      rows.map(async (row) =>
        toConversation(row, await this.lock.isHeld(row.id)),
      ),
    );
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  /** One of the agent's conversations; another's answers 404. */
  async getFor(userId: string, id: string): Promise<ConversationDetailDto> {
    const conversation = await this.own(userId, id);
    const [rows, isAnswering] = await Promise.all([
      this.conversations.messages(conversation.id, SHOWN_MESSAGES),
      this.lock.isHeld(conversation.id),
    ]);
    const pendingIds = await this.pendingIds(userId, rows);
    return {
      ...toConversation(conversation, isAnswering),
      messages: rows
        .map((row) => toMessage(row, pendingIds))
        .filter((message) => message !== null),
    };
  }

  /** Cards still waiting for Confirm (they expire after 5 minutes). */
  private async pendingIds(
    userId: string,
    rows: MessageRow[],
  ): Promise<Set<string>> {
    const ids = rows
      .map(confirmActionId)
      .filter((id): id is string => id !== null);
    const pending = await Promise.all(
      ids.map((id) => this.pending.isPending(userId, id)),
    );
    return new Set(ids.filter((_, index) => pending[index]));
  }

  /** Another agent's conversation answers 404 (security rules §2). */
  private async own(userId: string, id: string) {
    const conversation = await this.conversations.findOwn(id, userId);
    if (!conversation) throw assistantErrors.notFound();
    return conversation;
  }

  private async enqueue(
    conversationId: string,
    user: AuthUser,
    context: RequestContext,
  ): Promise<void> {
    const data: RunTurnJobData = {
      conversationId,
      userId: user.id,
      ipAddress: context.ipAddress,
      meta: { correlationId: context.requestId },
    };
    await this.queue.add(
      AssistantJobName.RUN_TURN,
      data,
      ASSISTANT_JOB_OPTIONS,
    );
  }
}
