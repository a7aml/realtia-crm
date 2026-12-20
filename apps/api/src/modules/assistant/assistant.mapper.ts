import { AssistantRole } from '../../generated/prisma/client.js';
import type { ConversationRow, MessageRow } from './assistant.repository.js';
import { AWAITING_CONFIRMATION } from './assistant.types.js';
import type {
  AssistantMessageDto,
  ConversationDto,
} from './dto/assistant.dto.js';

export function toConversation(
  row: ConversationRow,
  isAnswering: boolean,
): ConversationDto {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    isAnswering,
  };
}

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function errorMessageOf(result: Record<string, unknown>): string | null {
  if (!('error' in result)) return null;
  const error = asObject(result.error);
  return typeof error.message === 'string' ? error.message : 'Refused.';
}

/** The action id of a confirm card step, or null for any other step. */
export function confirmActionId(row: MessageRow): string | null {
  const result = asObject(row.toolResult);
  return row.role === AssistantRole.TOOL &&
    result.status === AWAITING_CONFIRMATION &&
    typeof result.action_id === 'string'
    ? result.action_id
    : null;
}

/**
 * What the agent's panel shows: their messages, the replies, one line per
 * tool run, and confirm cards. The model's tool calls are not shown.
 */
export function toMessage(
  row: MessageRow,
  pendingIds: ReadonlySet<string>,
): AssistantMessageDto | null {
  const base = {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    text: null,
    action: null,
    confirm: null,
  };
  const result = asObject(row.toolResult);
  if (row.role === AssistantRole.USER) {
    return { ...base, kind: 'agent', text: row.content };
  }
  const actionId = confirmActionId(row);
  if (actionId) {
    return {
      ...base,
      kind: 'confirm',
      confirm: {
        actionId,
        tool: row.toolName ?? 'unknown',
        summary: asObject(result.summary),
        isPending: pendingIds.has(actionId),
      },
    };
  }
  if (row.role === AssistantRole.TOOL || (row.toolName && !row.toolCallId)) {
    // A tool run, or the outcome of a confirmed or cancelled card.
    const error = errorMessageOf(result);
    return {
      ...base,
      kind: 'action',
      text: row.role === AssistantRole.ASSISTANT ? row.content : null,
      action: { tool: row.toolName ?? 'unknown', ok: error === null, error },
    };
  }
  return row.content ? { ...base, kind: 'assistant', text: row.content } : null;
}
