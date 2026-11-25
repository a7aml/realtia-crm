import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Auth error codes. Documented in docs/errors.md. */
export enum AuthErrorCode {
  INVALID_CREDENTIALS = 'AUTH_INVALID_CREDENTIALS',
  EMAIL_TAKEN = 'AUTH_EMAIL_TAKEN',
  ACCOUNT_DISABLED = 'AUTH_ACCOUNT_DISABLED',
  TOO_MANY_ATTEMPTS = 'AUTH_TOO_MANY_ATTEMPTS',
  WEAK_PASSWORD = 'AUTH_WEAK_PASSWORD',
  UNAUTHORIZED = 'AUTH_UNAUTHORIZED',
  FORBIDDEN = 'AUTH_FORBIDDEN',
  SESSION_EXPIRED = 'AUTH_SESSION_EXPIRED',
  SESSION_REVOKED = 'AUTH_SESSION_REVOKED',
  CSRF_INVALID = 'AUTH_CSRF_INVALID',
}

const error = (code: AuthErrorCode, message: string, status: HttpStatus) =>
  new AppException({ code, message, status });

export const authErrors = {
  /** Same answer for unknown email, wrong password and wrong sign-in page. */
  invalidCredentials: () =>
    error(
      AuthErrorCode.INVALID_CREDENTIALS,
      'Invalid email or password.',
      HttpStatus.UNAUTHORIZED,
    ),
  /** Reveals that the email is registered: accepted exception (ADR 0006). */
  emailTaken: () =>
    new AppException({
      code: AuthErrorCode.EMAIL_TAKEN,
      message: 'An account with this email already exists.',
      status: HttpStatus.CONFLICT,
      details: [
        {
          field: 'email',
          message: 'An account with this email already exists.',
        },
      ],
    }),
  accountDisabled: () =>
    error(
      AuthErrorCode.ACCOUNT_DISABLED,
      'This account cannot sign in. Contact support.',
      HttpStatus.FORBIDDEN,
    ),
  tooManyAttempts: () =>
    error(
      AuthErrorCode.TOO_MANY_ATTEMPTS,
      'Too many failed sign-in attempts. Try again later.',
      HttpStatus.TOO_MANY_REQUESTS,
    ),
  weakPassword: (problem: string) =>
    new AppException({
      code: AuthErrorCode.WEAK_PASSWORD,
      message: 'Choose a stronger password.',
      status: HttpStatus.BAD_REQUEST,
      details: [{ field: 'password', message: problem }],
    }),
  unauthorized: () =>
    error(
      AuthErrorCode.UNAUTHORIZED,
      'Sign in to continue.',
      HttpStatus.UNAUTHORIZED,
    ),
  forbidden: () =>
    error(
      AuthErrorCode.FORBIDDEN,
      'You do not have access to this.',
      HttpStatus.FORBIDDEN,
    ),
  sessionExpired: () =>
    error(
      AuthErrorCode.SESSION_EXPIRED,
      'Your session has expired. Sign in again.',
      HttpStatus.UNAUTHORIZED,
    ),
  sessionRevoked: () =>
    error(
      AuthErrorCode.SESSION_REVOKED,
      'Your session was ended for security reasons. Sign in again.',
      HttpStatus.UNAUTHORIZED,
    ),
  csrfInvalid: () =>
    error(
      AuthErrorCode.CSRF_INVALID,
      'The request could not be verified. Reload the page and try again.',
      HttpStatus.FORBIDDEN,
    ),
};
