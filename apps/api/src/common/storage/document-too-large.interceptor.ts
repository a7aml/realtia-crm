import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { catchError, type Observable, throwError } from 'rxjs';
import { storageErrors } from './storage.errors.js';

/**
 * The upload parser stops a file over the limit before the API can check
 * it; this gives that case the documented STORAGE_FILE_TOO_LARGE answer.
 * Place it before the FileInterceptor.
 */
@Injectable()
export class DocumentTooLargeInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? storageErrors.documentTooLarge()
              : error,
          ),
        ),
      );
  }
}
