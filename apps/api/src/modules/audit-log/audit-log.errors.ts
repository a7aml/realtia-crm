import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Audit log error codes. Documented in docs/errors.md. */
export enum AuditLogErrorCode {
  INVALID_PERIOD = 'AUDIT_LOG_INVALID_PERIOD',
  CURSOR_INVALID = 'AUDIT_LOG_CURSOR_INVALID',
}

export const auditLogErrors = {
  invalidPeriod: () =>
    new AppException({
      code: AuditLogErrorCode.INVALID_PERIOD,
      status: HttpStatus.BAD_REQUEST,
      message: 'Choose a start and an end date, in order.',
    }),
  cursorInvalid: () =>
    new AppException({
      code: AuditLogErrorCode.CURSOR_INVALID,
      status: HttpStatus.BAD_REQUEST,
      message: 'This page is no longer available. Reload the audit log.',
    }),
};
