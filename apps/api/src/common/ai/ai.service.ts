/**
 * The turn contract with apps/ai (docs/adr/0011-ai-assistant.md). Field
 * names are the service's (snake case), so they are sent as they are.
 */
export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type AiMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls: AiToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface AiToolSpec {
  name: string;
  description: string;
  /** A strict JSON schema: every property required, no others allowed. */
  parameters: Record<string, unknown>;
}

export interface AiTurnRequest {
  /** The agency's wall-clock time, e.g. 2026-12-20T10:00:00. */
  localNow: string;
  timeZone: string;
  messages: AiMessage[];
  tools: AiToolSpec[];
}

export type AiTurnResult =
  { type: 'reply'; text: string } | { type: 'tool_calls'; calls: AiToolCall[] };

export const AiFailure = {
  /** Not reachable, refused, or slower than AI_SERVICE_TIMEOUT_MS. */
  UNAVAILABLE: 'unavailable',
  /** The model answered badly (AI_INVALID_OUTPUT), or the answer was malformed. */
  INVALID_OUTPUT: 'invalid_output',
} as const;
export type AiFailure = (typeof AiFailure)[keyof typeof AiFailure];

export class AiServiceError extends Error {
  constructor(readonly failure: AiFailure) {
    super(`AI service failed: ${failure}`);
  }
}

/**
 * The AI service (Adapter pattern). The assistant depends only on this;
 * `HttpAiService` is the implementation. An abstract class so it can be the
 * Nest injection token.
 */
export abstract class AiService {
  /** One model step. Throws `AiServiceError`; the result is already checked. */
  abstract turn(
    request: AiTurnRequest,
    correlationId: string | null,
  ): Promise<AiTurnResult>;

  /** Speech to text for one clip. Throws `AiServiceError` (unavailable). */
  abstract transcribe(
    audio: Buffer,
    correlationId: string | null,
  ): Promise<string>;
}
