import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Offer error codes. Documented in docs/errors.md. */
export enum OfferErrorCode {
  NOT_FOUND = 'OFFER_NOT_FOUND',
  DEAL_CLOSED = 'OFFER_DEAL_CLOSED',
  STAGE_NOT_ALLOWED = 'OFFER_STAGE_NOT_ALLOWED',
  PENDING_EXISTS = 'OFFER_PENDING_EXISTS',
  ALREADY_ACCEPTED = 'OFFER_ALREADY_ACCEPTED',
  CURRENCY_MISMATCH = 'OFFER_CURRENCY_MISMATCH',
  EXPIRY_IN_PAST = 'OFFER_EXPIRY_IN_PAST',
  NOT_PENDING = 'OFFER_NOT_PENDING',
  EXPIRED = 'OFFER_EXPIRED',
}

const error = (
  code: OfferErrorCode,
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

export const offerErrors = {
  /** Also for an offer of another deal. */
  notFound: () =>
    error(OfferErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Offer not found.'),
  dealClosed: () =>
    error(
      OfferErrorCode.DEAL_CLOSED,
      HttpStatus.CONFLICT,
      'This deal is won or lost: its offers cannot change.',
    ),
  stageNotAllowed: () =>
    error(
      OfferErrorCode.STAGE_NOT_ALLOWED,
      HttpStatus.CONFLICT,
      'Offers are recorded from New to Negotiation. Move the deal back a stage first.',
    ),
  pendingExists: () =>
    error(
      OfferErrorCode.PENDING_EXISTS,
      HttpStatus.CONFLICT,
      'This deal already has a pending offer. Answer it first: accept, reject, counter or withdraw.',
    ),
  alreadyAccepted: () =>
    error(
      OfferErrorCode.ALREADY_ACCEPTED,
      HttpStatus.CONFLICT,
      'This deal already has an accepted offer. Move the deal back a stage to take new offers.',
    ),
  currencyMismatch: (currency: string) =>
    error(
      OfferErrorCode.CURRENCY_MISMATCH,
      HttpStatus.BAD_REQUEST,
      `Offers on this deal are in ${currency}.`,
      'currency',
    ),
  expiryInPast: () =>
    error(
      OfferErrorCode.EXPIRY_IN_PAST,
      HttpStatus.BAD_REQUEST,
      'Choose an expiry in the future.',
      'expiresAt',
    ),
  notPending: (status: string) =>
    error(
      OfferErrorCode.NOT_PENDING,
      HttpStatus.CONFLICT,
      `Only a pending offer can be answered; this one is ${status.toLowerCase()}.`,
    ),
  expired: () =>
    error(
      OfferErrorCode.EXPIRED,
      HttpStatus.CONFLICT,
      'This offer has expired.',
    ),
};
