import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { ErrorDetail } from '../../common/exceptions/error-response.interface.js';
import { MAX_PHOTOS_PER_PROPERTY } from './properties.types.js';

/** Property error codes. Documented in docs/errors.md. */
export enum PropertyErrorCode {
  NOT_FOUND = 'PROPERTY_NOT_FOUND',
  OWNER_INVALID = 'PROPERTY_OWNER_INVALID',
  READ_ONLY = 'PROPERTY_READ_ONLY',
  INVALID_STATUS_TRANSITION = 'PROPERTY_INVALID_STATUS_TRANSITION',
  NOT_PUBLISHABLE = 'PROPERTY_NOT_PUBLISHABLE',
  CANNOT_DELETE = 'PROPERTY_CANNOT_DELETE',
  PHOTO_NOT_FOUND = 'PROPERTY_PHOTO_NOT_FOUND',
  PHOTO_LIMIT = 'PROPERTY_PHOTO_LIMIT',
  PHOTO_REQUIRED = 'PROPERTY_PHOTO_REQUIRED',
  PHOTO_ORDER_INVALID = 'PROPERTY_PHOTO_ORDER_INVALID',
}

const error = (
  code: PropertyErrorCode,
  status: HttpStatus,
  message: string,
  details: ErrorDetail[] = [],
) => new AppException({ code, status, message, details });

export const propertyErrors = {
  /** Also for a listing the user may not see: its existence is never revealed. */
  notFound: () =>
    error(
      PropertyErrorCode.NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'Property not found.',
    ),
  ownerInvalid: () =>
    error(
      PropertyErrorCode.OWNER_INVALID,
      HttpStatus.BAD_REQUEST,
      'Choose one of your owners.',
      [{ field: 'ownerId', message: 'Choose one of your owners.' }],
    ),
  readOnly: () =>
    error(
      PropertyErrorCode.READ_ONLY,
      HttpStatus.CONFLICT,
      'Sold and rented listings can no longer be changed.',
    ),
  invalidTransition: (from: string, to: string) =>
    error(
      PropertyErrorCode.INVALID_STATUS_TRANSITION,
      HttpStatus.CONFLICT,
      `A listing cannot move from ${from} to ${to}.`,
    ),
  /** `details` lists each missing requirement, by field. */
  notPublishable: (details: ErrorDetail[]) =>
    error(
      PropertyErrorCode.NOT_PUBLISHABLE,
      HttpStatus.CONFLICT,
      'This listing is missing what it needs to go live.',
      details,
    ),
  cannotDelete: () =>
    error(
      PropertyErrorCode.CANNOT_DELETE,
      HttpStatus.CONFLICT,
      'Only drafts without viewings can be deleted. Withdraw the listing instead.',
    ),
  photoNotFound: () =>
    error(
      PropertyErrorCode.PHOTO_NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'Photo not found.',
    ),
  photoLimit: () =>
    error(
      PropertyErrorCode.PHOTO_LIMIT,
      HttpStatus.CONFLICT,
      `A listing can have at most ${MAX_PHOTOS_PER_PROPERTY} photos.`,
    ),
  photoRequired: () =>
    error(
      PropertyErrorCode.PHOTO_REQUIRED,
      HttpStatus.CONFLICT,
      'A published listing needs at least one photo. Add another before deleting this one.',
    ),
  photoOrderInvalid: () =>
    error(
      PropertyErrorCode.PHOTO_ORDER_INVALID,
      HttpStatus.BAD_REQUEST,
      "The order must list each of this listing's photos exactly once.",
    ),
};
