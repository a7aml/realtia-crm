import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Assistant error codes. Documented in docs/errors.md. */
export enum AssistantErrorCode {
  NOT_FOUND = 'ASSISTANT_CONVERSATION_NOT_FOUND',
  TURN_IN_PROGRESS = 'ASSISTANT_TURN_IN_PROGRESS',
  ACTION_NOT_FOUND = 'ASSISTANT_ACTION_NOT_FOUND',
  AUDIO_MISSING = 'ASSISTANT_AUDIO_MISSING',
  AUDIO_TOO_LARGE = 'ASSISTANT_AUDIO_TOO_LARGE',
  AUDIO_UNSUPPORTED = 'ASSISTANT_AUDIO_UNSUPPORTED',
  VOICE_UNAVAILABLE = 'ASSISTANT_VOICE_UNAVAILABLE',
}

export const assistantErrors = {
  notFound: () =>
    new AppException({
      code: AssistantErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Conversation not found.',
    }),
  turnInProgress: () =>
    new AppException({
      code: AssistantErrorCode.TURN_IN_PROGRESS,
      status: HttpStatus.CONFLICT,
      message: 'The assistant is still answering. Wait for it to finish.',
    }),
  actionNotFound: () =>
    new AppException({
      code: AssistantErrorCode.ACTION_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'This change expired or was already handled. Ask again.',
    }),
  audioMissing: () =>
    new AppException({
      code: AssistantErrorCode.AUDIO_MISSING,
      status: HttpStatus.BAD_REQUEST,
      message: 'Send one audio clip in the "audio" field.',
    }),
  audioTooLarge: () =>
    new AppException({
      code: AssistantErrorCode.AUDIO_TOO_LARGE,
      status: HttpStatus.PAYLOAD_TOO_LARGE,
      message: 'Recordings can be at most 60 seconds.',
    }),
  audioUnsupported: () =>
    new AppException({
      code: AssistantErrorCode.AUDIO_UNSUPPORTED,
      status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      message: 'This recording format is not supported.',
    }),
  voiceUnavailable: () =>
    new AppException({
      code: AssistantErrorCode.VOICE_UNAVAILABLE,
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Voice input is unavailable. Type your message instead.',
    }),
};
