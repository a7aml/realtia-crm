import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Activity error codes. Documented in docs/errors.md. */
export enum ActivityErrorCode {
  NOT_FOUND = 'ACTIVITY_NOT_FOUND',
  RECORD_NOT_FOUND = 'ACTIVITY_RECORD_NOT_FOUND',
  EDIT_WINDOW_CLOSED = 'ACTIVITY_EDIT_WINDOW_CLOSED',
  IN_FUTURE = 'ACTIVITY_IN_FUTURE',
  BODY_REQUIRED = 'ACTIVITY_BODY_REQUIRED',
  REASON_REQUIRED = 'ACTIVITY_REASON_REQUIRED',
}

export const activityErrors = {
  notFound: () =>
    new AppException({
      code: ActivityErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Activity not found.',
    }),
  recordNotFound: () =>
    new AppException({
      code: ActivityErrorCode.RECORD_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'The record was not found.',
    }),
  editWindowClosed: () =>
    new AppException({
      code: ActivityErrorCode.EDIT_WINDOW_CLOSED,
      status: HttpStatus.CONFLICT,
      message:
        'Activities can be changed for 24 hours after they are logged. Ask an admin to delete it.',
    }),
  inFuture: () =>
    new AppException({
      code: ActivityErrorCode.IN_FUTURE,
      status: HttpStatus.BAD_REQUEST,
      message: 'An activity records something that already happened.',
    }),
  bodyRequired: () =>
    new AppException({
      code: ActivityErrorCode.BODY_REQUIRED,
      status: HttpStatus.BAD_REQUEST,
      message: 'Write the note.',
    }),
  reasonRequired: () =>
    new AppException({
      code: ActivityErrorCode.REASON_REQUIRED,
      status: HttpStatus.BAD_REQUEST,
      message: 'Say why the activity is deleted.',
    }),
};
