import { Injectable } from '@nestjs/common';
import { AiService, AiServiceError } from '../../common/ai/ai.service.js';
import { assistantErrors } from './assistant.errors.js';

/** ADR 0011: at most 5 MB, about 60 seconds of compressed speech. */
export const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

/** The real container, from the first bytes; the browser's type is not trusted. */
export function isSupportedAudio(clip: Buffer): boolean {
  const head = (start: number, end: number) =>
    clip.subarray(start, end).toString('latin1');
  return (
    clip.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) || // webm
    head(0, 4) === 'OggS' ||
    (clip.length > 12 && head(4, 8) === 'ftyp') || // mp4 / m4a
    (head(0, 4) === 'RIFF' && head(8, 12) === 'WAVE')
  );
}

/**
 * ai-assistant.md §5: speech to text for the input box. Voice never sends
 * anything by itself, and the clip is never stored.
 */
@Injectable()
export class AssistantVoiceService {
  constructor(private readonly ai: AiService) {}

  async transcribe(
    clip: Buffer | undefined,
    correlationId: string | null,
  ): Promise<{ text: string }> {
    if (!clip || clip.length === 0) throw assistantErrors.audioMissing();
    if (clip.length > MAX_AUDIO_BYTES) throw assistantErrors.audioTooLarge();
    if (!isSupportedAudio(clip)) throw assistantErrors.audioUnsupported();
    try {
      return { text: await this.ai.transcribe(clip, correlationId) };
    } catch (error) {
      if (error instanceof AiServiceError) {
        throw assistantErrors.voiceUnavailable();
      }
      throw error;
    }
  }
}
