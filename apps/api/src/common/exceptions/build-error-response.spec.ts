import { HttpStatus, NotFoundException } from '@nestjs/common';
import { AppException } from './app.exception.js';
import { buildErrorResponse } from './build-error-response.js';
import { CommonErrorCode } from './error-codes.js';

const REQUEST_ID = 'req-1';
const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('buildErrorResponse', () => {
  it('keeps the code, message and details of an AppException', () => {
    const exception = new AppException({
      code: 'PROPERTY_NOT_FOUND',
      message: 'Property not found',
      status: HttpStatus.NOT_FOUND,
      details: [{ field: 'id', message: 'unknown' }],
    });

    expect(
      buildErrorResponse({ exception, requestId: REQUEST_ID, now: NOW }),
    ).toEqual({
      statusCode: 404,
      code: 'PROPERTY_NOT_FOUND',
      message: 'Property not found',
      requestId: REQUEST_ID,
      timestamp: NOW.toISOString(),
      details: [{ field: 'id', message: 'unknown' }],
    });
  });

  it('maps a framework HttpException to a common code by status', () => {
    const body = buildErrorResponse({
      exception: new NotFoundException('Cannot GET /nope'),
      requestId: REQUEST_ID,
    });

    expect(body.statusCode).toBe(404);
    expect(body.code).toBe(CommonErrorCode.NOT_FOUND);
  });

  it('hides the details of an unknown error behind a generic 500', () => {
    const body = buildErrorResponse({
      exception: new Error('connection to 10.0.0.5 refused'),
      requestId: REQUEST_ID,
    });

    expect(body.statusCode).toBe(500);
    expect(body.code).toBe(CommonErrorCode.INTERNAL_ERROR);
    expect(body.message).toBe('Internal server error');
  });
});
