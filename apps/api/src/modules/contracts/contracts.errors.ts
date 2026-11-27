import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Contract error codes. Documented in docs/errors.md. */
export enum ContractErrorCode {
  NOT_FOUND = 'CONTRACT_NOT_FOUND',
  EXISTS = 'CONTRACT_EXISTS',
  NO_ACCEPTED_OFFER = 'CONTRACT_NO_ACCEPTED_OFFER',
  DEAL_CLOSED = 'CONTRACT_DEAL_CLOSED',
  TYPE_MISMATCH = 'CONTRACT_TYPE_MISMATCH',
  CURRENCY_MISMATCH = 'CONTRACT_CURRENCY_MISMATCH',
  END_DATE_REQUIRED = 'CONTRACT_END_DATE_REQUIRED',
  DATES_INVALID = 'CONTRACT_DATES_INVALID',
  NOT_DRAFT = 'CONTRACT_NOT_DRAFT',
  INVALID_STATUS_TRANSITION = 'CONTRACT_INVALID_STATUS_TRANSITION',
  DOCUMENT_REQUIRED = 'CONTRACT_DOCUMENT_REQUIRED',
  SIGNED_AT_INVALID = 'CONTRACT_SIGNED_AT_INVALID',
  TERMINATION_REASON_REQUIRED = 'CONTRACT_TERMINATION_REASON_REQUIRED',
  DOCUMENT_LOCKED = 'CONTRACT_DOCUMENT_LOCKED',
  DOCUMENT_MISSING = 'CONTRACT_DOCUMENT_MISSING',
}

const error = (
  code: ContractErrorCode,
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

export const contractErrors = {
  notFound: () =>
    error(
      ContractErrorCode.NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'This deal has no contract.',
    ),
  exists: () =>
    error(
      ContractErrorCode.EXISTS,
      HttpStatus.CONFLICT,
      'This deal already has a contract.',
    ),
  noAcceptedOffer: () =>
    error(
      ContractErrorCode.NO_ACCEPTED_OFFER,
      HttpStatus.CONFLICT,
      'A contract needs an accepted offer first.',
    ),
  dealClosed: () =>
    error(
      ContractErrorCode.DEAL_CLOSED,
      HttpStatus.CONFLICT,
      'This deal is won or lost: its contract cannot change this way.',
    ),
  typeMismatch: () =>
    error(
      ContractErrorCode.TYPE_MISMATCH,
      HttpStatus.BAD_REQUEST,
      'The contract type must match the deal: a sale contract for a sale, a rental for a rent deal.',
      'type',
    ),
  currencyMismatch: (currency: string) =>
    error(
      ContractErrorCode.CURRENCY_MISMATCH,
      HttpStatus.BAD_REQUEST,
      `This deal is in ${currency}.`,
      'currency',
    ),
  endDateRequired: () =>
    error(
      ContractErrorCode.END_DATE_REQUIRED,
      HttpStatus.BAD_REQUEST,
      'A rental contract needs an end date.',
      'endDate',
    ),
  datesInvalid: () =>
    error(
      ContractErrorCode.DATES_INVALID,
      HttpStatus.BAD_REQUEST,
      'The end date must be after the start date.',
      'endDate',
    ),
  notDraft: () =>
    error(
      ContractErrorCode.NOT_DRAFT,
      HttpStatus.CONFLICT,
      'Only a draft contract can be edited or deleted.',
    ),
  invalidTransition: (from: string, to: string) =>
    error(
      ContractErrorCode.INVALID_STATUS_TRANSITION,
      HttpStatus.CONFLICT,
      `A contract cannot move from ${from} to ${to}.`,
      'status',
    ),
  documentRequired: () =>
    error(
      ContractErrorCode.DOCUMENT_REQUIRED,
      HttpStatus.CONFLICT,
      'Upload the signed PDF before marking the contract as signed.',
    ),
  signedAtInvalid: () =>
    error(
      ContractErrorCode.SIGNED_AT_INVALID,
      HttpStatus.BAD_REQUEST,
      'Give the signing date; it cannot be in the future.',
      'signedAt',
    ),
  terminationReasonRequired: () =>
    error(
      ContractErrorCode.TERMINATION_REASON_REQUIRED,
      HttpStatus.BAD_REQUEST,
      'Say why the contract is terminated.',
      'terminationReason',
    ),
  documentLocked: () =>
    error(
      ContractErrorCode.DOCUMENT_LOCKED,
      HttpStatus.CONFLICT,
      'The PDF of a signed contract cannot be replaced.',
    ),
  documentMissing: () =>
    error(
      ContractErrorCode.DOCUMENT_MISSING,
      HttpStatus.NOT_FOUND,
      'This contract has no PDF yet.',
    ),
};
