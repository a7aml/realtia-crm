import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Report error codes. Documented in docs/errors.md. */
export enum ReportErrorCode {
  INVALID_PERIOD = 'REPORT_INVALID_PERIOD',
  SORT_INVALID = 'REPORT_SORT_INVALID',
}

export const reportErrors = {
  invalidPeriod: (message: string) =>
    new AppException({
      code: ReportErrorCode.INVALID_PERIOD,
      status: HttpStatus.BAD_REQUEST,
      message,
    }),
  sortInvalid: (allowed: string[]) =>
    new AppException({
      code: ReportErrorCode.SORT_INVALID,
      status: HttpStatus.BAD_REQUEST,
      message: `Sort by one of: ${allowed.join(', ')}.`,
      details: [{ field: 'sort', message: `One of: ${allowed.join(', ')}` }],
    }),
};
