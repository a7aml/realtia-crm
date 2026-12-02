import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Message error codes. Documented in docs/errors.md. */
export enum MessageErrorCode {
  CONVERSATION_NOT_FOUND = 'CONVERSATION_NOT_FOUND',
  CONVERSATION_CLOSED = 'CONVERSATION_CLOSED',
  NO_PORTAL_LOGIN = 'CONVERSATION_NO_PORTAL_LOGIN',
  NO_AGENT = 'CONVERSATION_NO_AGENT',
  RECORD_NOT_FOUND = 'CONVERSATION_RECORD_NOT_FOUND',
  MESSAGE_NOT_FOUND = 'MESSAGE_NOT_FOUND',
  DELETE_WINDOW_CLOSED = 'MESSAGE_DELETE_WINDOW_CLOSED',
  CURSOR_INVALID = 'MESSAGE_CURSOR_INVALID',
}

export const messageErrors = {
  conversationNotFound: () =>
    new AppException({
      code: MessageErrorCode.CONVERSATION_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Conversation not found.',
    }),
  closed: () =>
    new AppException({
      code: MessageErrorCode.CONVERSATION_CLOSED,
      status: HttpStatus.CONFLICT,
      message:
        'This conversation is closed: the other person can no longer read it.',
    }),
  noPortalLogin: () =>
    new AppException({
      code: MessageErrorCode.NO_PORTAL_LOGIN,
      status: HttpStatus.CONFLICT,
      message:
        'This contact has no portal login linked, so they cannot read messages.',
    }),
  noAgent: () =>
    new AppException({
      code: MessageErrorCode.NO_AGENT,
      status: HttpStatus.CONFLICT,
      message: 'You have no agent assigned yet.',
    }),
  recordNotFound: () =>
    new AppException({
      code: MessageErrorCode.RECORD_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'The client or owner was not found.',
    }),
  messageNotFound: () =>
    new AppException({
      code: MessageErrorCode.MESSAGE_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Message not found.',
    }),
  deleteWindowClosed: () =>
    new AppException({
      code: MessageErrorCode.DELETE_WINDOW_CLOSED,
      status: HttpStatus.CONFLICT,
      message: 'Messages can be deleted for 15 minutes after sending.',
    }),
  cursorInvalid: () =>
    new AppException({
      code: MessageErrorCode.CURSOR_INVALID,
      status: HttpStatus.BAD_REQUEST,
      message: 'That message is not in this conversation.',
    }),
};
