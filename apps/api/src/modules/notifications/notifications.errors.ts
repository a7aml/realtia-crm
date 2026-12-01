import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Notification error codes. Documented in docs/errors.md. */
export enum NotificationErrorCode {
  NOT_FOUND = 'NOTIFICATION_NOT_FOUND',
  CURSOR_INVALID = 'NOTIFICATION_CURSOR_INVALID',
}

export const notificationErrors = {
  notFound: () =>
    new AppException({
      code: NotificationErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Notification not found.',
    }),
  cursorInvalid: () =>
    new AppException({
      code: NotificationErrorCode.CURSOR_INVALID,
      status: HttpStatus.BAD_REQUEST,
      message: 'This page is no longer available. Reload your notifications.',
    }),
};
