import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Requirement } from './deal-stage.machine.js';

/** Deal error codes. Documented in docs/errors.md. */
export enum DealErrorCode {
  NOT_FOUND = 'DEAL_NOT_FOUND',
  CLIENT_INVALID = 'DEAL_CLIENT_INVALID',
  PROPERTY_UNAVAILABLE = 'DEAL_PROPERTY_UNAVAILABLE',
  TYPE_MISMATCH = 'DEAL_TYPE_MISMATCH',
  ALREADY_EXISTS = 'DEAL_ALREADY_EXISTS',
  CONFLICT = 'DEAL_CONFLICT',
  INVALID_STAGE_TRANSITION = 'DEAL_INVALID_STAGE_TRANSITION',
  REQUIREMENT_NOT_MET = 'DEAL_REQUIREMENT_NOT_MET',
  NOTE_REQUIRED = 'DEAL_NOTE_REQUIRED',
  CONTRACT_NOT_DRAFT = 'DEAL_CONTRACT_NOT_DRAFT',
  NOT_REOPENABLE = 'DEAL_NOT_REOPENABLE',
  CLOSED = 'DEAL_CLOSED',
}

const error = (
  code: DealErrorCode,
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

const REQUIREMENT_MESSAGES: Record<Requirement, string> = {
  OFFER_NEEDED: 'Record an offer before moving the deal to Offer.',
  COUNTER_OR_PENDING_NEEDED:
    'Negotiation needs a counter-offer or a pending offer.',
  ACCEPTED_OFFER_NEEDED: 'Contract needs an accepted offer.',
  CONTRACT_SIGNATURE_NEEDED: 'A deal is won only when its contract is signed.',
};

export const dealErrors = {
  /** Also for a deal the user may not see. */
  notFound: () =>
    error(DealErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Deal not found.'),
  clientInvalid: () =>
    error(
      DealErrorCode.CLIENT_INVALID,
      HttpStatus.BAD_REQUEST,
      'Choose one of your clients who is a lead or active.',
      'clientId',
    ),
  /** Same answer for a listing that is not open and one that is not visible. */
  propertyUnavailable: () =>
    error(
      DealErrorCode.PROPERTY_UNAVAILABLE,
      HttpStatus.CONFLICT,
      'This listing is not open for deals. Only available, reserved and under-offer listings can be used.',
      'propertyId',
    ),
  typeMismatch: () =>
    error(
      DealErrorCode.TYPE_MISMATCH,
      HttpStatus.BAD_REQUEST,
      'The deal type must match the listing: a sale listing needs a sale deal, a rental listing a rent deal.',
      'dealType',
    ),
  alreadyExists: () =>
    error(
      DealErrorCode.ALREADY_EXISTS,
      HttpStatus.CONFLICT,
      'This client already has an open deal on this listing.',
    ),
  conflict: () =>
    error(
      DealErrorCode.CONFLICT,
      HttpStatus.CONFLICT,
      'This deal was changed by someone else. Reload it and try again.',
    ),
  invalidTransition: (from: string, to: string) =>
    error(
      DealErrorCode.INVALID_STAGE_TRANSITION,
      HttpStatus.CONFLICT,
      `A deal cannot move from ${from} to ${to}.`,
      'stage',
    ),
  requirementNotMet: (requirement: Requirement) =>
    error(
      DealErrorCode.REQUIREMENT_NOT_MET,
      HttpStatus.CONFLICT,
      REQUIREMENT_MESSAGES[requirement],
      'stage',
    ),
  noteRequired: (message: string) =>
    error(DealErrorCode.NOTE_REQUIRED, HttpStatus.BAD_REQUEST, message, 'note'),
  contractNotDraft: () =>
    error(
      DealErrorCode.CONTRACT_NOT_DRAFT,
      HttpStatus.CONFLICT,
      'The contract has been sent. The deal can only be marked as lost now.',
    ),
  notReopenable: () =>
    error(
      DealErrorCode.NOT_REOPENABLE,
      HttpStatus.CONFLICT,
      'This deal cannot be reopened: the listing is no longer available.',
    ),
  closed: () =>
    error(
      DealErrorCode.CLOSED,
      HttpStatus.CONFLICT,
      'Won and lost deals cannot be edited.',
    ),
};
