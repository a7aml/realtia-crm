import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Export error codes. Documented in docs/errors.md. */
export enum ExportErrorCode {
  NOT_FOUND = 'EXPORT_NOT_FOUND',
  NOT_READY = 'EXPORT_NOT_READY',
  EXPIRED = 'EXPORT_EXPIRED',
  RATE_LIMITED = 'EXPORT_RATE_LIMITED',
  // Stored on a FAILED export (error column), never thrown to a request.
  TOO_LARGE = 'EXPORT_TOO_LARGE',
  FORBIDDEN = 'EXPORT_FORBIDDEN',
  INVALID_FILTERS = 'EXPORT_INVALID_FILTERS',
  FAILED = 'EXPORT_FAILED',
}

export const exportErrors = {
  /** A filter that does not belong to this export type (request time). */
  filtersInvalid: (fields: string[]) =>
    new AppException({
      code: ExportErrorCode.INVALID_FILTERS,
      status: HttpStatus.BAD_REQUEST,
      message: 'These filters do not apply to this export.',
      details: fields.map((field) => ({
        field,
        message: 'Not a filter of this export',
      })),
    }),
  notFound: () =>
    new AppException({
      code: ExportErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Export not found.',
    }),
  notReady: () =>
    new AppException({
      code: ExportErrorCode.NOT_READY,
      status: HttpStatus.CONFLICT,
      message: 'This export is not ready to download.',
    }),
  expired: () =>
    new AppException({
      code: ExportErrorCode.EXPIRED,
      status: HttpStatus.GONE,
      message: 'This export has expired. Export the report again.',
    }),
  rateLimited: (limit: number) =>
    new AppException({
      code: ExportErrorCode.RATE_LIMITED,
      status: HttpStatus.TOO_MANY_REQUESTS,
      message: `You can request ${limit} exports per hour. Try again later.`,
    }),
};
