import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorDetail } from './error-response.interface.js';

export interface AppExceptionOptions {
  code: string;
  message: string;
  status: HttpStatus;
  details?: ErrorDetail[];
}

/** Base class for every domain error: carries a stable, documented code. */
export class AppException extends HttpException {
  readonly code: string;
  readonly details: ErrorDetail[];

  constructor({ code, message, status, details = [] }: AppExceptionOptions) {
    super(message, status);
    this.code = code;
    this.details = details;
  }
}
