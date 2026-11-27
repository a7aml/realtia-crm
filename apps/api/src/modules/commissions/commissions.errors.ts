import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Commission error codes. Documented in docs/errors.md. */
export enum CommissionErrorCode {
  NOT_FOUND = 'COMMISSION_NOT_FOUND',
  INVALID_STATUS_TRANSITION = 'COMMISSION_INVALID_STATUS_TRANSITION',
  NOT_ADJUSTABLE = 'COMMISSION_NOT_ADJUSTABLE',
  PAID_AT_INVALID = 'COMMISSION_PAID_AT_INVALID',
  CANCEL_NOTE_REQUIRED = 'COMMISSION_CANCEL_NOTE_REQUIRED',
  INVALID_PERIOD = 'COMMISSION_INVALID_PERIOD',
}

export const commissionErrors = {
  /** Also for another agent's commission; `ids` when some of a batch are. */
  notFound: (ids: string[] = []) =>
    new AppException({
      code: CommissionErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message:
        ids.length > 1
          ? 'Some of these commissions were not found.'
          : 'Commission not found.',
      details: ids.map((id) => ({ field: 'ids', message: id })),
    }),
  /** Bulk actions are all-or-nothing: the details name every refused one. */
  invalidTransition: (to: string, refused: { id: string; status: string }[]) =>
    new AppException({
      code: CommissionErrorCode.INVALID_STATUS_TRANSITION,
      status: HttpStatus.CONFLICT,
      message:
        refused.length > 1
          ? `${refused.length} of these commissions cannot move to ${to}. Nothing was changed.`
          : `This commission cannot move to ${to}.`,
      details: refused.map(({ id, status }) => ({
        field: id,
        message: `is ${status}`,
      })),
    }),
  notAdjustable: (status: string) =>
    new AppException({
      code: CommissionErrorCode.NOT_ADJUSTABLE,
      status: HttpStatus.CONFLICT,
      message: `Only pending or approved commissions can be adjusted; this one is ${status.toLowerCase()}.`,
    }),
  paidAtInvalid: () =>
    new AppException({
      code: CommissionErrorCode.PAID_AT_INVALID,
      status: HttpStatus.BAD_REQUEST,
      message: 'The payment date cannot be in the future.',
      details: [
        {
          field: 'paidAt',
          message: 'The payment date cannot be in the future.',
        },
      ],
    }),
  cancelNoteRequired: () =>
    new AppException({
      code: CommissionErrorCode.CANCEL_NOTE_REQUIRED,
      status: HttpStatus.BAD_REQUEST,
      message: 'Say why the commission is cancelled.',
      details: [
        { field: 'note', message: 'Say why the commission is cancelled.' },
      ],
    }),
  invalidPeriod: (message: string) =>
    new AppException({
      code: CommissionErrorCode.INVALID_PERIOD,
      status: HttpStatus.BAD_REQUEST,
      message,
    }),
};
