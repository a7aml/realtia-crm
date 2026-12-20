import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Assistant error codes. Documented in docs/errors.md. */
export enum AssistantErrorCode {
  NOT_FOUND = 'ASSISTANT_CONVERSATION_NOT_FOUND',
  TURN_IN_PROGRESS = 'ASSISTANT_TURN_IN_PROGRESS',
  ACTION_NOT_FOUND = 'ASSISTANT_ACTION_NOT_FOUND',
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
};
