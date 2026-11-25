import { HttpException, HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception.js';
import { CommonErrorCode, ERROR_CODE_BY_STATUS } from './error-codes.js';
import type { ErrorResponse } from './error-response.interface.js';

const INTERNAL_ERROR_MESSAGE = 'Internal server error';

interface BuildErrorResponseInput {
  exception: unknown;
  requestId: string;
  now?: Date;
}

/**
 * Converts any thrown value into the public error shape.
 * Unknown errors become a generic 500 so no internals reach the client.
 */
export function buildErrorResponse({
  exception,
  requestId,
  now = new Date(),
}: BuildErrorResponseInput): ErrorResponse {
  const base = { requestId, timestamp: now.toISOString() };

  if (exception instanceof AppException) {
    return {
      ...base,
      statusCode: exception.getStatus(),
      code: exception.code,
      message: exception.message,
      details: exception.details,
    };
  }

  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    return {
      ...base,
      statusCode,
      code:
        ERROR_CODE_BY_STATUS[statusCode as HttpStatus] ??
        CommonErrorCode.HTTP_ERROR,
      message: exception.message,
      details: [],
    };
  }

  return {
    ...base,
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    code: CommonErrorCode.INTERNAL_ERROR,
    message: INTERNAL_ERROR_MESSAGE,
    details: [],
  };
}
