import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { toLoggableError } from '../logger/loggable-error.js';
import { resolveRequestId } from '../logger/request-id.js';
import { buildErrorResponse } from './build-error-response.js';

const SERVER_ERROR_STATUS: number = HttpStatus.INTERNAL_SERVER_ERROR;

/**
 * Global filter: every error leaves the API in one shape.
 * Only unexpected (5xx) errors are logged here; 4xx responses are already
 * recorded by the request log at `warn`, so each error is logged once.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    @InjectPinoLogger(AllExceptionsFilter.name)
    private readonly logger: PinoLogger,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    // Requests rejected before the logger middleware (e.g. body too large)
    // have no id yet, so resolve one here.
    const requestId =
      typeof request.id === 'string'
        ? request.id
        : resolveRequestId(request, response);
    const body = buildErrorResponse({ exception, requestId });

    if (body.statusCode >= SERVER_ERROR_STATUS) {
      this.logger.error(
        { err: toLoggableError(exception), code: body.code },
        'Unhandled error',
      );
    }

    response.status(body.statusCode).json(body);
  }
}
