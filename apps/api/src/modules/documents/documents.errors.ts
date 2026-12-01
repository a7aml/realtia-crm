import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MAX_DOCUMENTS_PER_RECORD } from './documents.types.js';

/** Document error codes. Documented in docs/errors.md. */
export enum DocumentErrorCode {
  NOT_FOUND = 'DOCUMENT_NOT_FOUND',
  RECORD_NOT_FOUND = 'DOCUMENT_RECORD_NOT_FOUND',
  FILE_MISSING = 'DOCUMENT_FILE_MISSING',
  LIMIT_REACHED = 'DOCUMENT_LIMIT_REACHED',
  RESTORE_NOT_ALLOWED = 'DOCUMENT_RESTORE_NOT_ALLOWED',
}

export const documentErrors = {
  notFound: () =>
    new AppException({
      code: DocumentErrorCode.NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Document not found.',
    }),
  recordNotFound: () =>
    new AppException({
      code: DocumentErrorCode.RECORD_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'The record was not found.',
    }),
  fileMissing: () =>
    new AppException({
      code: DocumentErrorCode.FILE_MISSING,
      status: HttpStatus.BAD_REQUEST,
      message: 'Choose a file to upload.',
    }),
  limitReached: () =>
    new AppException({
      code: DocumentErrorCode.LIMIT_REACHED,
      status: HttpStatus.CONFLICT,
      message: `A record can have at most ${MAX_DOCUMENTS_PER_RECORD} documents. Delete one first.`,
    }),
  restoreNotAllowed: () =>
    new AppException({
      code: DocumentErrorCode.RESTORE_NOT_ALLOWED,
      status: HttpStatus.CONFLICT,
      message:
        'This document can no longer be restored: it was deleted more than 30 days ago, its record was deleted, or it is a signed contract.',
    }),
};
