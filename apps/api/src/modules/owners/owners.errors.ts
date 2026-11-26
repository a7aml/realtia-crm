import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Owner error codes. Documented in docs/errors.md. */
export enum OwnerErrorCode {
  NOT_FOUND = 'OWNER_NOT_FOUND',
  DUPLICATE = 'OWNER_DUPLICATE',
  CONTACT_REQUIRED = 'OWNER_CONTACT_REQUIRED',
  HAS_PROPERTIES = 'OWNER_HAS_PROPERTIES',
}

export const ownerErrors = {
  /** Also for another agent's owner: its existence is never revealed. */
  notFound: () =>
    new AppException({
      code: OwnerErrorCode.NOT_FOUND,
      message: 'Owner not found.',
      status: HttpStatus.NOT_FOUND,
    }),
  /** Never says which record or whose: owners.md §3. */
  duplicate: () =>
    new AppException({
      code: OwnerErrorCode.DUPLICATE,
      message:
        'An owner with this email or phone already exists. Contact your admin.',
      status: HttpStatus.CONFLICT,
    }),
  contactRequired: () =>
    new AppException({
      code: OwnerErrorCode.CONTACT_REQUIRED,
      message: 'Enter an email or a phone number.',
      status: HttpStatus.BAD_REQUEST,
      details: [
        { field: 'email', message: 'Enter an email or a phone number.' },
        { field: 'phone', message: 'Enter an email or a phone number.' },
      ],
    }),
  hasProperties: () =>
    new AppException({
      code: OwnerErrorCode.HAS_PROPERTIES,
      message:
        'This owner has properties. Remove or reassign them before deleting the owner.',
      status: HttpStatus.CONFLICT,
    }),
};
