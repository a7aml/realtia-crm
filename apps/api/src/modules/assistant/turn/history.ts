import type { AiMessage } from '../../../common/ai/ai.service.js';
import { AssistantRole } from '../../../generated/prisma/client.js';
import type { MessageRow } from '../assistant.repository.js';

/** The AI service refuses longer tool results (apps/ai turns schema). */
export const MAX_TOOL_RESULT_LENGTH = 20_000;

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export function toolResultText(result: Record<string, unknown>): string {
  const text = JSON.stringify(result);
  return text.length <= MAX_TOOL_RESULT_LENGTH
    ? text
    : JSON.stringify({
        error: { code: 'RESULT_TOO_LARGE', message: 'Ask for less at once.' },
      });
}

function toAiMessage(row: MessageRow): AiMessage | null {
  switch (row.role) {
    case AssistantRole.USER:
      return row.content ? { role: 'user', content: row.content } : null;
    case AssistantRole.ASSISTANT:
      return {
        role: 'assistant',
        content: row.content,
        tool_calls:
          row.toolName && row.toolCallId
            ? [
                {
                  id: row.toolCallId,
                  name: row.toolName,
                  arguments: asObject(row.toolArguments),
                },
              ]
            : [],
      };
    case AssistantRole.TOOL:
      return row.toolCallId
        ? {
            role: 'tool',
            tool_call_id: row.toolCallId,
            content: toolResultText(asObject(row.toolResult)),
          }
        : null;
  }
}

/**
 * The stored steps as the model reads them. The history is cut to the
 * newest steps, so it starts at the first agent message left: a tool result
 * never appears without the call before it.
 */
export function toAiHistory(rows: MessageRow[]): AiMessage[] {
  const messages = rows
    .map(toAiMessage)
    .filter((message): message is AiMessage => message !== null);
  const start = messages.findIndex((message) => message.role === 'user');
  return start === -1 ? [] : messages.slice(start);
}
