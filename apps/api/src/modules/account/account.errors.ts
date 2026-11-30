import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Account error codes. Documented in docs/errors.md. */
export enum AccountErrorCode {
  NOT_FOUND = 'ACCOUNT_NOT_FOUND',
  PHONE_REQUIRED = 'ACCOUNT_PHONE_REQUIRED',
  SESSION_NOT_FOUND = 'ACCOUNT_SESSION_NOT_FOUND',
}

export const accountErrors = {
  notFound: () =>
    new AppException({
      code: AccountErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Account not found.',
    }),
  phoneRequired: () =>
    new AppException({
      code: AccountErrorCode.PHONE_REQUIRED,
      status: HttpStatus.BAD_REQUEST,
      message: 'Agents need a phone number.',
      details: [{ field: 'phone', message: 'Agents need a phone number.' }],
    }),
  sessionNotFound: () =>
    new AppException({
      code: AccountErrorCode.SESSION_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'This session has already ended.',
    }),
};
