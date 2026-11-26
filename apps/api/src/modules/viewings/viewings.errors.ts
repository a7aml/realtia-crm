import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Viewing error codes. Documented in docs/errors.md. */
export enum ViewingErrorCode {
  NOT_FOUND = 'VIEWING_NOT_FOUND',
  CLIENT_INVALID = 'VIEWING_CLIENT_INVALID',
  PROPERTY_UNAVAILABLE = 'VIEWING_PROPERTY_UNAVAILABLE',
  IN_PAST = 'VIEWING_IN_PAST',
  TIME_CONFLICT = 'VIEWING_TIME_CONFLICT',
  INVALID_STATUS_TRANSITION = 'VIEWING_INVALID_STATUS_TRANSITION',
  NOT_STARTED = 'VIEWING_NOT_STARTED',
  CANCEL_REASON_REQUIRED = 'VIEWING_CANCEL_REASON_REQUIRED',
  NOT_RESCHEDULABLE = 'VIEWING_NOT_RESCHEDULABLE',
  FEEDBACK_NOT_ALLOWED = 'VIEWING_FEEDBACK_NOT_ALLOWED',
}

const error = (
  code: ViewingErrorCode,
  status: HttpStatus,
  message: string,
  field?: string,
) =>
  new AppException({
    code,
    status,
    message,
    details: field ? [{ field, message }] : [],
  });

export const viewingErrors = {
  /** Also for a viewing the user may not see. */
  notFound: () =>
    error(
      ViewingErrorCode.NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'Viewing not found.',
    ),
  clientInvalid: () =>
    error(
      ViewingErrorCode.CLIENT_INVALID,
      HttpStatus.BAD_REQUEST,
      'Choose one of your clients.',
      'clientId',
    ),
  /** Same answer for a listing that is not open and one that is not visible. */
  propertyUnavailable: () =>
    error(
      ViewingErrorCode.PROPERTY_UNAVAILABLE,
      HttpStatus.CONFLICT,
      'This listing is not open for viewings. Only available, reserved and under-offer listings can be booked.',
      'propertyId',
    ),
  inPast: () =>
    error(
      ViewingErrorCode.IN_PAST,
      HttpStatus.BAD_REQUEST,
      'Choose a time in the future.',
      'scheduledAt',
    ),
  timeConflict: () =>
    error(
      ViewingErrorCode.TIME_CONFLICT,
      HttpStatus.CONFLICT,
      'You or this listing already have a viewing at that time. Choose another time.',
      'scheduledAt',
    ),
  invalidTransition: (from: string, to: string) =>
    error(
      ViewingErrorCode.INVALID_STATUS_TRANSITION,
      HttpStatus.CONFLICT,
      `A viewing cannot move from ${from} to ${to}.`,
    ),
  notStarted: () =>
    error(
      ViewingErrorCode.NOT_STARTED,
      HttpStatus.CONFLICT,
      'This can only be recorded once the viewing has started.',
    ),
  cancelReasonRequired: () =>
    error(
      ViewingErrorCode.CANCEL_REASON_REQUIRED,
      HttpStatus.BAD_REQUEST,
      'Say why the viewing is cancelled.',
      'cancelReason',
    ),
  notReschedulable: () =>
    error(
      ViewingErrorCode.NOT_RESCHEDULABLE,
      HttpStatus.CONFLICT,
      'Only requested or confirmed viewings can be rescheduled.',
    ),
  feedbackNotAllowed: () =>
    error(
      ViewingErrorCode.FEEDBACK_NOT_ALLOWED,
      HttpStatus.CONFLICT,
      'Feedback can be added once the viewing is completed.',
    ),
};
