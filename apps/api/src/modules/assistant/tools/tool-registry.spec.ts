import { NotFoundException } from '@nestjs/common';
import { IsString } from 'class-validator';
import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../../common/exceptions/app.exception.js';
import {
  type AssistantTool,
  type ToolContext,
  ToolRisk,
} from './assistant-tool.js';
import { ToolErrorCode, ToolRegistry } from './tool-registry.js';

class NoteArguments {
  @IsString() record_id!: string;
  @IsString() body!: string;
}

const RECORD = '0190a0b0-0000-7000-8000-000000000001';

function noteTool(execute: AssistantTool<NoteArguments>['execute']) {
  const tool: AssistantTool<NoteArguments> = {
    definition: {
      name: 'log_note',
      description: 'Note',
      parameters: {
        type: 'object',
        properties: { record_id: {}, body: {} },
        required: ['record_id', 'body'],
        additionalProperties: false,
      },
    },
    risk: ToolRisk.WRITE,
    argumentsType: NoteArguments,
    recordIds: (args) => [args.record_id],
    execute,
  };
  return tool as unknown as AssistantTool;
}

const context = {} as ToolContext;
const call = (args: Record<string, unknown>, name = 'log_note') => ({
  id: 'c1',
  name,
  arguments: args,
});

describe('ToolRegistry', () => {
  const execute = vi.fn();
  const registry = new ToolRegistry([noteTool(execute)]);
  const seen = new Set([RECORD]);

  const errorCode = (outcome: { result: Record<string, unknown> }) =>
    (outcome.result.error as { code: string } | undefined)?.code;

  const checked = (args: Record<string, unknown>, name?: string) => {
    const result = registry.check(call(args, name), seen);
    return 'refusal' in result ? errorCode(result.refusal) : 'ok';
  };

  it('passes a listed tool with valid arguments and a seen record', () => {
    expect(checked({ record_id: RECORD, body: 'Wants a balcony' })).toBe('ok');
  });

  it('refuses an unknown tool', () => {
    expect(checked({}, 'drop_tables')).toBe(ToolErrorCode.UNKNOWN_TOOL);
  });

  it.each([
    [{ record_id: RECORD }],
    [{ record_id: RECORD, body: 42 }],
    [{ record_id: RECORD, body: 'x', agentId: 'someone-else' }],
  ])('refuses invalid arguments %j', (args) => {
    expect(checked(args)).toBe(ToolErrorCode.INVALID_ARGUMENTS);
  });

  it('refuses a record id no lookup returned', () => {
    expect(
      checked({ record_id: '0190a0b0-0000-7000-8000-00000000dead', body: 'x' }),
    ).toBe(ToolErrorCode.UNKNOWN_RECORD);
  });

  it("passes a module's refusal back to the model", async () => {
    execute.mockRejectedValueOnce(
      new AppException({
        code: 'VIEWING_TIME_CONFLICT',
        status: HttpStatus.CONFLICT,
        message: 'That time is taken.',
      }),
    );
    const outcome = await registry.execute(noteTool(execute), {}, context);
    expect(outcome.result).toEqual({
      error: { code: 'VIEWING_TIME_CONFLICT', message: 'That time is taken.' },
    });
  });

  it('keeps a not-found a not-found', async () => {
    execute.mockRejectedValueOnce(new NotFoundException());
    const outcome = await registry.execute(noteTool(execute), {}, context);
    expect(errorCode(outcome)).toBe('HTTP_404');
  });

  it('hides unexpected errors from the model', async () => {
    execute.mockRejectedValueOnce(new Error('connection to 10.0.0.5 lost'));
    const outcome = await registry.execute(noteTool(execute), {}, context);
    expect(outcome.result).toEqual({
      error: {
        code: ToolErrorCode.TOOL_FAILED,
        message: 'Something went wrong.',
      },
    });
  });
});
