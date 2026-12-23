import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  AiFailure,
  AiService,
  AiServiceError,
  type AiTurnRequest,
  type AiTurnResult,
} from './ai.service.js';

const toolCall = z.strictObject({
  id: z.string().min(1).max(100),
  name: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
  arguments: z.record(z.string(), z.unknown()),
});

// The service is internal, but its answer comes from a model: untrusted
// input (security rules §17), checked before anything reads it.
const turnResult = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('reply'), text: z.string().min(1) }),
  z.strictObject({
    type: z.literal('tool_calls'),
    calls: z.array(toolCall).length(1),
  }),
]);

const transcription = z.strictObject({ text: z.string().max(2000) });

/** ai-assistant.md §5: a clip is short; it is not worth a long wait. */
const TRANSCRIBE_TIMEOUT_MS = 20_000;

/** apps/ai over the private network, with the shared service token. */
@Injectable()
export class HttpAiService extends AiService {
  private readonly logger = new Logger(HttpAiService.name);

  constructor(private readonly config: AppConfigService) {
    super();
  }

  async turn(
    request: AiTurnRequest,
    correlationId: string | null,
  ): Promise<AiTurnResult> {
    const { url, token, timeoutMs } = this.config.aiService;
    const started = Date.now();
    let response: Response;
    try {
      response = await fetch(new URL('/v1/turns', url), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Token': token,
          ...(correlationId ? { 'X-Request-Id': correlationId } : {}),
        },
        body: JSON.stringify({
          context: { local_now: request.localNow, time_zone: request.timeZone },
          messages: request.messages,
          tools: request.tools,
        }),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error',
      });
    } catch (error) {
      this.logCall(started, null, error);
      throw new AiServiceError(AiFailure.UNAVAILABLE);
    }
    this.logCall(started, response.status);
    return this.read(response);
  }

  async transcribe(
    audio: Buffer,
    correlationId: string | null,
  ): Promise<string> {
    const { url, token } = this.config.aiService;
    const started = Date.now();
    let response: Response;
    try {
      // The clip goes as it is, held in memory only (never stored).
      response = await fetch(new URL('/v1/transcriptions', url), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Service-Token': token,
          ...(correlationId ? { 'X-Request-Id': correlationId } : {}),
        },
        body: new Uint8Array(audio),
        signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
        redirect: 'error',
      });
    } catch (error) {
      this.logCall(started, null, error);
      throw new AiServiceError(AiFailure.UNAVAILABLE);
    }
    this.logCall(started, response.status);
    if (!response.ok) throw new AiServiceError(AiFailure.UNAVAILABLE);
    const parsed = transcription.safeParse(
      await response.json().catch(() => null),
    );
    if (!parsed.success) throw new AiServiceError(AiFailure.INVALID_OUTPUT);
    return parsed.data.text;
  }

  private async read(response: Response): Promise<AiTurnResult> {
    if (response.status === 502 || response.status === 504) {
      const code = await this.errorCode(response);
      throw new AiServiceError(
        code === 'AI_INVALID_OUTPUT'
          ? AiFailure.INVALID_OUTPUT
          : AiFailure.UNAVAILABLE,
      );
    }
    if (!response.ok) {
      // 400/401/413 here are our bugs or a wrong token: logged, never retried.
      this.logger.error({ status: response.status }, 'AI service refused');
      throw new AiServiceError(AiFailure.UNAVAILABLE);
    }
    const parsed = turnResult.safeParse(
      await response.json().catch(() => null),
    );
    if (!parsed.success) {
      this.logger.warn('AI service answer malformed');
      throw new AiServiceError(AiFailure.INVALID_OUTPUT);
    }
    return parsed.data;
  }

  private async errorCode(response: Response): Promise<string | null> {
    const body: unknown = await response.json().catch(() => null);
    return body && typeof body === 'object' && 'code' in body
      ? String(body.code)
      : null;
  }

  private logCall(started: number, status: number | null, error?: unknown) {
    const fields = {
      service: 'ai',
      status,
      durationMs: Date.now() - started,
      ...(error
        ? { err: error instanceof Error ? error.name : 'unknown' }
        : {}),
    };
    if (status === null) this.logger.warn(fields, 'AI service call failed');
    else this.logger.log(fields, 'AI service called');
  }
}
