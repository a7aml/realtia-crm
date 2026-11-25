import { HttpStatus } from '@nestjs/common';

/** Codes shared by every module. Documented in docs/errors.md. */
export enum CommonErrorCode {
  VALIDATION_FAILED = 'COMMON_VALIDATION_FAILED',
  BAD_REQUEST = 'COMMON_BAD_REQUEST',
  UNAUTHORIZED = 'COMMON_UNAUTHORIZED',
  FORBIDDEN = 'COMMON_FORBIDDEN',
  NOT_FOUND = 'COMMON_NOT_FOUND',
  CONFLICT = 'COMMON_CONFLICT',
  PAYLOAD_TOO_LARGE = 'COMMON_PAYLOAD_TOO_LARGE',
  TOO_MANY_REQUESTS = 'COMMON_TOO_MANY_REQUESTS',
  SERVICE_UNAVAILABLE = 'COMMON_SERVICE_UNAVAILABLE',
  HTTP_ERROR = 'COMMON_HTTP_ERROR',
  INTERNAL_ERROR = 'COMMON_INTERNAL_ERROR',
}

/** Code used for framework HttpExceptions that carry no code of their own. */
export const ERROR_CODE_BY_STATUS: Readonly<
  Partial<Record<HttpStatus, CommonErrorCode>>
> = {
  [HttpStatus.BAD_REQUEST]: CommonErrorCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: CommonErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: CommonErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: CommonErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: CommonErrorCode.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: CommonErrorCode.PAYLOAD_TOO_LARGE,
  [HttpStatus.TOO_MANY_REQUESTS]: CommonErrorCode.TOO_MANY_REQUESTS,
  [HttpStatus.SERVICE_UNAVAILABLE]: CommonErrorCode.SERVICE_UNAVAILABLE,
};
