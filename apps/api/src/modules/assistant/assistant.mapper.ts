import { AssistantRole } from '../../generated/prisma/client.js';
import type { ConversationRow, MessageRow } from './assistant.repository.js';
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

const errorMessageOf = (result: unknown): string | null => {
  if (!result || typeof result !== 'object' || !('error' in result)) {
    return null;
  }
  const error = result.error;
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : 'Refused.';
};

/**
 * What the agent's panel shows: their messages, the replies, and one line
 * per tool run. The model's tool calls themselves are not shown.
 */
export function toMessage(row: MessageRow): AssistantMessageDto | null {
  const base = { id: row.id, createdAt: row.createdAt.toISOString() };
  if (row.role === AssistantRole.USER) {
    return { ...base, kind: 'agent', text: row.content, action: null };
  }
  if (row.role === AssistantRole.ASSISTANT) {
    return row.content
      ? { ...base, kind: 'assistant', text: row.content, action: null }
      : null;
  }
  const error = errorMessageOf(row.toolResult);
  return {
    ...base,
    kind: 'action',
    text: null,
    action: { tool: row.toolName ?? 'unknown', ok: error === null, error },
  };
}
