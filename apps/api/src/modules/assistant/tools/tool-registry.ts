import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { AiToolCall, AiToolSpec } from '../../../common/ai/ai.service.js';
import { AppException } from '../../../common/exceptions/app.exception.js';
import type {
  AssistantTool,
  PreparedAction,
  ToolContext,
  ToolOutcome,
} from './assistant-tool.js';

/** The tools the assistant may use (ai-assistant.md §2); the only list. */
export const ASSISTANT_TOOLS = Symbol('ASSISTANT_TOOLS');

/** Why a call did not run; the model sees the code and message. */
export const ToolErrorCode = {
  UNKNOWN_TOOL: 'UNKNOWN_TOOL',
  INVALID_ARGUMENTS: 'INVALID_ARGUMENTS',
  UNKNOWN_RECORD: 'UNKNOWN_RECORD',
  TOOL_FAILED: 'TOOL_FAILED',
} as const;

const refused = (code: string, message: string): ToolOutcome => ({
  result: { error: { code, message } },
  referencedIds: [],
});

function schemaFields(tool: AssistantTool): Set<string> {
  const properties = tool.definition.parameters.properties;
  return new Set(
    properties && typeof properties === 'object' ? Object.keys(properties) : [],
  );
}

/**
 * Fields the tool does not take, or that fail its DTO. The schema check
 * also covers tools without arguments, whose DTO has no rules to run.
 */
function invalidFields(
  tool: AssistantTool,
  raw: Record<string, unknown>,
): string[] {
  const allowed = schemaFields(tool);
  const unknown = Object.keys(raw).filter((field) => !allowed.has(field));
  if (unknown.length > 0) return unknown;
  const errors = validateSync(plainToInstance(tool.argumentsType, raw), {
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: false,
  });
  return errors.map((error) => error.property);
}

/**
 * Checks and runs one proposed call (ADR 0011): the tool must be listed,
 * its arguments must pass the DTO, and every record id must have come from
 * a tool result earlier in the conversation. The owning module then checks
 * access as for any request. A failure goes back to the model, never up.
 */
@Injectable()
export class ToolRegistry {
  private readonly logger = new Logger(ToolRegistry.name);
  private readonly byName: Map<string, AssistantTool>;

  constructor(@Inject(ASSISTANT_TOOLS) tools: AssistantTool[]) {
    this.byName = new Map(tools.map((tool) => [tool.definition.name, tool]));
  }

  specs(): AiToolSpec[] {
    return [...this.byName.values()].map((tool) => tool.definition);
  }

  find(name: string): AssistantTool | null {
    return this.byName.get(name) ?? null;
  }

  /** The validated arguments, or the refusal to send back to the model. */
  check(
    call: AiToolCall,
    seenIds: ReadonlySet<string>,
  ): { tool: AssistantTool; args: object } | { refusal: ToolOutcome } {
    const tool = this.byName.get(call.name);
    if (!tool) {
      return {
        refusal: refused(ToolErrorCode.UNKNOWN_TOOL, 'No such tool.'),
      };
    }
    const invalid = invalidFields(tool, call.arguments);
    if (invalid.length > 0) {
      return {
        refusal: refused(
          ToolErrorCode.INVALID_ARGUMENTS,
          `Invalid arguments: ${invalid.join(', ')}.`,
        ),
      };
    }
    const args = plainToInstance(tool.argumentsType, call.arguments);
    if (tool.recordIds(args).some((id) => !seenIds.has(id))) {
      return {
        refusal: refused(
          ToolErrorCode.UNKNOWN_RECORD,
          'Use only record ids that a lookup returned in this conversation.',
        ),
      };
    }
    return { tool, args };
  }

  /** Runs a checked call; a module's refusal becomes the model's error. */
  async execute(
    tool: AssistantTool,
    args: object,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    try {
      return await tool.execute(args, context);
    } catch (error) {
      return this.refusalOf(tool.definition.name, error);
    }
  }

  /** CONFIRM tools: the card, or the refusal to send back to the model. */
  async prepare(
    tool: AssistantTool,
    args: object,
    context: ToolContext,
  ): Promise<PreparedAction<object> | { refusal: ToolOutcome }> {
    if (!tool.prepare) {
      throw new Error(`Tool ${tool.definition.name} cannot be confirmed`);
    }
    try {
      return await tool.prepare(args, context);
    } catch (error) {
      return { refusal: this.refusalOf(tool.definition.name, error) };
    }
  }

  private refusalOf(name: string, error: unknown): ToolOutcome {
    if (error instanceof AppException) {
      return refused(error.code, error.message);
    }
    if (error instanceof HttpException && error.getStatus() < 500) {
      // 404 stays "not found": the model never learns a record exists.
      return refused(`HTTP_${error.getStatus()}`, error.message);
    }
    this.logger.error(
      { tool: name, err: error instanceof Error ? error.message : 'unknown' },
      'Assistant tool failed',
    );
    return refused(ToolErrorCode.TOOL_FAILED, 'Something went wrong.');
  }
}
