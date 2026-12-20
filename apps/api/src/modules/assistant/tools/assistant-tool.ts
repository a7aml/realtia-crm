import type { ClassConstructor } from 'class-transformer';
import type { AuthUser } from '../../../common/auth/auth-user.js';
import type { RequestContext } from '../../../common/auth/request-context.decorator.js';
import type { AiToolSpec } from '../../../common/ai/ai.service.js';

/** How much a tool can change (ai-assistant.md §2, §4). */
export const ToolRisk = {
  READ: 'read',
  WRITE: 'write',
  /** Waits for the agent's Confirm button. */
  CONFIRM: 'confirm',
} as const;
export type ToolRisk = (typeof ToolRisk)[keyof typeof ToolRisk];

/** Who the tool acts for, and the records this conversation has seen. */
export interface ToolContext {
  user: AuthUser;
  /** `source` is always AI_ASSISTANT, so every audit row says so. */
  request: RequestContext;
  timeZone: string;
}

/** What the model sees, and the CRM records it names (pdpa.md erasure). */
export interface ToolOutcome {
  result: Record<string, unknown>;
  referencedIds: string[];
}

/**
 * One assistant tool (Strategy pattern). It calls the owning module's
 * public service method as the agent, so that module's rules apply as they
 * do for the agent's own clicks. `result` holds only the fields
 * ai-assistant.md §7 allows.
 */
export interface AssistantTool<Args extends object = object> {
  readonly definition: AiToolSpec;
  readonly risk: ToolRisk;
  /** The class-validator DTO the model's arguments must pass. */
  readonly argumentsType: ClassConstructor<Args>;
  /** Record ids in the arguments: each must come from an earlier lookup. */
  recordIds(args: Args): string[];
  execute(args: Args, context: ToolContext): Promise<ToolOutcome>;
  /**
   * CONFIRM tools only: reads what the card shows (every value, from and
   * to) and returns the arguments to run on Confirm, with the version seen,
   * so a record changed meanwhile is refused (ai-assistant.md §4).
   */
  prepare?(args: Args, context: ToolContext): Promise<PreparedAction<Args>>;
}

export interface PreparedAction<Args> {
  /** What the agent confirms; shown on the card and sent to the model. */
  summary: Record<string, unknown>;
  args: Args;
  referencedIds: string[];
}

/** The JSON schema of a tool with no arguments. */
export const NO_PARAMETERS = {
  type: 'object',
  properties: {},
  required: [],
  additionalProperties: false,
} as const;
