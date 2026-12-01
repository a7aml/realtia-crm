import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Task error codes. Documented in docs/errors.md. */
export enum TaskErrorCode {
  NOT_FOUND = 'TASK_NOT_FOUND',
  RECORD_NOT_FOUND = 'TASK_RECORD_NOT_FOUND',
  INVALID_STATUS_TRANSITION = 'TASK_INVALID_STATUS_TRANSITION',
}

export const taskErrors = {
  notFound: () =>
    new AppException({
      code: TaskErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Task not found.',
    }),
  recordNotFound: () =>
    new AppException({
      code: TaskErrorCode.RECORD_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'The record was not found.',
    }),
  invalidStatusTransition: () =>
    new AppException({
      code: TaskErrorCode.INVALID_STATUS_TRANSITION,
      status: HttpStatus.CONFLICT,
      message: 'The task cannot move to that status from where it is now.',
    }),
};
