import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Admin dashboard error codes. Documented in docs/errors.md. */
export enum DashboardErrorCode {
  INVALID_PERIOD = 'DASHBOARD_INVALID_PERIOD',
}

export const dashboardErrors = {
  invalidPeriod: (message: string) =>
    new AppException({
      code: DashboardErrorCode.INVALID_PERIOD,
      message,
      status: HttpStatus.BAD_REQUEST,
      details: [{ field: 'period', message }],
    }),
};
