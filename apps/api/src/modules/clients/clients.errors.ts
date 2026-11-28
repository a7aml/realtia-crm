import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { ErrorDetail } from '../../common/exceptions/error-response.interface.js';

/** Client error codes. Documented in docs/errors.md. */
export enum ClientErrorCode {
  NOT_FOUND = 'CLIENT_NOT_FOUND',
  DUPLICATE = 'CLIENT_DUPLICATE',
  CONTACT_REQUIRED = 'CLIENT_CONTACT_REQUIRED',
  INVALID_STATUS_TRANSITION = 'CLIENT_INVALID_STATUS_TRANSITION',
  LOST_REASON_REQUIRED = 'CLIENT_LOST_REASON_REQUIRED',
  HAS_HISTORY = 'CLIENT_HAS_HISTORY',
  LEAD_SOURCE_INVALID = 'CLIENT_LEAD_SOURCE_INVALID',
  LEAD_SOURCE_REQUIRED = 'CLIENT_LEAD_SOURCE_REQUIRED',
  PREFERENCES_INVALID = 'CLIENT_PREFERENCES_INVALID',
}

const CONTACT_MESSAGE = 'Enter an email or a phone number.';

export const clientErrors = {
  /** Also for another agent's client: its existence is never revealed. */
  notFound: () =>
    new AppException({
      code: ClientErrorCode.NOT_FOUND,
      message: 'Client not found.',
      status: HttpStatus.NOT_FOUND,
    }),
  /** Never says which record or whose (clients.md §3). */
  duplicate: () =>
    new AppException({
      code: ClientErrorCode.DUPLICATE,
      message:
        'A client with this email or phone already exists. Contact your admin.',
      status: HttpStatus.CONFLICT,
    }),
  contactRequired: () =>
    new AppException({
      code: ClientErrorCode.CONTACT_REQUIRED,
      message: CONTACT_MESSAGE,
      status: HttpStatus.BAD_REQUEST,
      details: [
        { field: 'email', message: CONTACT_MESSAGE },
        { field: 'phone', message: CONTACT_MESSAGE },
      ],
    }),
  invalidTransition: (from: string, to: string) =>
    new AppException({
      code: ClientErrorCode.INVALID_STATUS_TRANSITION,
      message: `A client cannot move from ${from} to ${to}.`,
      status: HttpStatus.CONFLICT,
    }),
  lostReasonRequired: () =>
    new AppException({
      code: ClientErrorCode.LOST_REASON_REQUIRED,
      message: 'Say why the client was lost.',
      status: HttpStatus.BAD_REQUEST,
      details: [
        { field: 'lostReason', message: 'Say why the client was lost.' },
      ],
    }),
  hasHistory: () =>
    new AppException({
      code: ClientErrorCode.HAS_HISTORY,
      message:
        'This client has viewings or deals, so they can’t be deleted. Mark them as lost instead.',
      status: HttpStatus.CONFLICT,
    }),
  leadSourceInvalid: () =>
    new AppException({
      code: ClientErrorCode.LEAD_SOURCE_INVALID,
      message: 'Choose one of the offered lead sources.',
      status: HttpStatus.BAD_REQUEST,
      details: [
        {
          field: 'leadSourceId',
          message: 'Choose one of the offered lead sources.',
        },
      ],
    }),
  leadSourceRequired: () =>
    new AppException({
      code: ClientErrorCode.LEAD_SOURCE_REQUIRED,
      message: 'Choose where the client came from ("Other" if unsure).',
      status: HttpStatus.BAD_REQUEST,
      details: [
        {
          field: 'leadSourceId',
          message: 'Choose where the client came from ("Other" if unsure).',
        },
      ],
    }),
  /** `details` names each range that is upside down. */
  preferencesInvalid: (details: ErrorDetail[]) =>
    new AppException({
      code: ClientErrorCode.PREFERENCES_INVALID,
      message: 'Some preference ranges are upside down.',
      status: HttpStatus.BAD_REQUEST,
      details,
    }),
};
