import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Personal data request error codes. Documented in docs/errors.md. */
export enum PrivacyErrorCode {
  NOT_LINKED = 'PRIVACY_NOT_LINKED',
  NOT_FOUND = 'PRIVACY_REQUEST_NOT_FOUND',
  RECORD_NOT_FOUND = 'PRIVACY_RECORD_NOT_FOUND',
  ALREADY_PENDING = 'PRIVACY_REQUEST_ALREADY_PENDING',
  NOT_PENDING = 'PRIVACY_REQUEST_NOT_PENDING',
  EMAIL_MISMATCH = 'PRIVACY_EMAIL_MISMATCH',
  NAME_MISMATCH = 'PRIVACY_NAME_MISMATCH',
  BLOCKED = 'PRIVACY_ERASURE_BLOCKED',
  NOT_ERASURE = 'PRIVACY_NOT_AN_ERASURE',
  FILE_NOT_READY = 'PRIVACY_FILE_NOT_READY',
  FILE_EXPIRED = 'PRIVACY_FILE_EXPIRED',
}

export const privacyErrors = {
  notLinked: () =>
    new AppException({
      code: PrivacyErrorCode.NOT_LINKED,
      status: HttpStatus.NOT_FOUND,
      message: 'Your account is not linked to a record yet.',
    }),
  notFound: () =>
    new AppException({
      code: PrivacyErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Request not found.',
    }),
  recordNotFound: () =>
    new AppException({
      code: PrivacyErrorCode.RECORD_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Client or owner not found, or already erased.',
    }),
  alreadyPending: () =>
    new AppException({
      code: PrivacyErrorCode.ALREADY_PENDING,
      status: HttpStatus.CONFLICT,
      message: 'A request of this kind is already open for this person.',
    }),
  notPending: () =>
    new AppException({
      code: PrivacyErrorCode.NOT_PENDING,
      status: HttpStatus.CONFLICT,
      message: 'This request is no longer open.',
    }),
  emailMismatch: () =>
    new AppException({
      code: PrivacyErrorCode.EMAIL_MISMATCH,
      status: HttpStatus.BAD_REQUEST,
      message: 'Type your account email to confirm.',
      details: [{ field: 'email', message: 'Does not match your email' }],
    }),
  nameMismatch: () =>
    new AppException({
      code: PrivacyErrorCode.NAME_MISMATCH,
      status: HttpStatus.BAD_REQUEST,
      message: "Type the person's name to confirm.",
      details: [{ field: 'name', message: 'Does not match the name' }],
    }),
  blocked: (reasons: string[]) =>
    new AppException({
      code: PrivacyErrorCode.BLOCKED,
      status: HttpStatus.CONFLICT,
      message:
        'The data is still needed. Close these first or refuse the request.',
      details: reasons.map((message) => ({ field: 'record', message })),
    }),
  notErasure: () =>
    new AppException({
      code: PrivacyErrorCode.NOT_ERASURE,
      status: HttpStatus.CONFLICT,
      message: 'Only erasure requests can be approved or refused.',
    }),
  fileNotReady: () =>
    new AppException({
      code: PrivacyErrorCode.FILE_NOT_READY,
      status: HttpStatus.CONFLICT,
      message: 'The copy is not ready yet. Try again in a minute.',
    }),
  fileExpired: () =>
    new AppException({
      code: PrivacyErrorCode.FILE_EXPIRED,
      status: HttpStatus.GONE,
      message: 'This copy has expired. Ask for a new one.',
    }),
};
