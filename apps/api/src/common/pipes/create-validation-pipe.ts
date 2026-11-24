import { HttpStatus, ValidationError, ValidationPipe } from '@nestjs/common';
import { AppException } from '../exceptions/app.exception.js';
import { CommonErrorCode } from '../exceptions/error-codes.js';
import type { ErrorDetail } from '../exceptions/error-response.interface.js';

/** Flattens nested class-validator errors into `{ field: 'a.b', message }` pairs. */
export function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): ErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({
      field,
      message,
    }));
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new AppException({
        code: CommonErrorCode.VALIDATION_FAILED,
        message: 'Validation failed',
        status: HttpStatus.BAD_REQUEST,
        details: flattenValidationErrors(errors),
      }),
  });
}
