import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Lead source error codes. Documented in docs/errors.md. */
export enum LeadSourceErrorCode {
  NOT_FOUND = 'LEAD_SOURCE_NOT_FOUND',
  DUPLICATE = 'LEAD_SOURCE_DUPLICATE',
  IN_USE = 'LEAD_SOURCE_IN_USE',
  PROTECTED = 'LEAD_SOURCE_PROTECTED',
  ORDER_INVALID = 'LEAD_SOURCE_ORDER_INVALID',
  INVALID_PERIOD = 'LEAD_SOURCE_INVALID_PERIOD',
}

const error = (
  code: LeadSourceErrorCode,
  status: HttpStatus,
  message: string,
  field?: string,
) =>
  new AppException({
    code,
    status,
    message,
    details: field ? [{ field, message }] : [],
  });

export const leadSourceErrors = {
  notFound: () =>
    error(
      LeadSourceErrorCode.NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'Lead source not found.',
    ),
  duplicate: () =>
    error(
      LeadSourceErrorCode.DUPLICATE,
      HttpStatus.CONFLICT,
      'A lead source with this name already exists.',
      'name',
    ),
  inUse: (clients: number) =>
    error(
      LeadSourceErrorCode.IN_USE,
      HttpStatus.CONFLICT,
      `${clients} client${clients === 1 ? '' : 's'} use this source. Deactivate it instead.`,
    ),
  protectedSource: () =>
    error(
      LeadSourceErrorCode.PROTECTED,
      HttpStatus.CONFLICT,
      '"Other" is always available: it cannot be renamed, deactivated or deleted.',
    ),
  orderInvalid: () =>
    error(
      LeadSourceErrorCode.ORDER_INVALID,
      HttpStatus.BAD_REQUEST,
      'Send every lead source exactly once, in the new order.',
      'ids',
    ),
  invalidPeriod: (message: string) =>
    error(LeadSourceErrorCode.INVALID_PERIOD, HttpStatus.BAD_REQUEST, message),
};
