import { AssistantRole } from '../../../generated/prisma/client.js';
import type { MessageRow } from '../assistant.repository.js';
import { MAX_TOOL_RESULT_LENGTH, toAiHistory } from './history.js';

const row = (over: Partial<MessageRow>): MessageRow => ({
  id: 'm',
  role: AssistantRole.USER,
  content: null,
  toolCallId: null,
  toolName: null,
  toolArguments: null,
  toolResult: null,
  createdAt: new Date(),
  ...over,
});

describe('toAiHistory', () => {
  it('maps agent text, tool calls, results and replies', () => {
    expect(
      toAiHistory([
        row({ role: AssistantRole.USER, content: 'Today?' }),
        row({
          role: AssistantRole.ASSISTANT,
          toolCallId: 'c1',
          toolName: 'get_my_day',
          toolArguments: {},
        }),
        row({
          role: AssistantRole.TOOL,
          toolCallId: 'c1',
          toolResult: { a: 1 },
        }),
        row({ role: AssistantRole.ASSISTANT, content: 'Quiet.' }),
      ]),
    ).toEqual([
      { role: 'user', content: 'Today?' },
      {
        role: 'assistant',
        content: null,
        tool_calls: [{ id: 'c1', name: 'get_my_day', arguments: {} }],
      },
      { role: 'tool', tool_call_id: 'c1', content: '{"a":1}' },
      { role: 'assistant', content: 'Quiet.', tool_calls: [] },
    ]);
  });

  it('starts at the first agent message, so no result lacks its call', () => {
    const history = toAiHistory([
      row({ role: AssistantRole.TOOL, toolCallId: 'old', toolResult: {} }),
      row({ role: AssistantRole.ASSISTANT, content: 'Done.' }),
      row({ role: AssistantRole.USER, content: 'Next' }),
    ]);
    expect(history).toEqual([{ role: 'user', content: 'Next' }]);
  });

  it('replaces a result too large for the AI service', () => {
    const [, result] = toAiHistory([
      row({ role: AssistantRole.USER, content: 'All' }),
      row({
        role: AssistantRole.TOOL,
        toolCallId: 'c1',
        toolResult: { text: 'x'.repeat(MAX_TOOL_RESULT_LENGTH) },
      }),
    ]);
    expect(result).toMatchObject({ role: 'tool' });
    expect('content' in result && result.content).toContain('RESULT_TOO_LARGE');
  });
});
