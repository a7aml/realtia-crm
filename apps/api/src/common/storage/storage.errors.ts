import { HttpStatus } from '@nestjs/common';
import { AppException } from '../exceptions/app.exception.js';
import { MAX_DOCUMENT_BYTES, MAX_IMAGE_BYTES } from './storage.constants.js';

/** File storage error codes. Documented in docs/errors.md. */
export enum StorageErrorCode {
  UPLOAD_NOT_FOUND = 'STORAGE_UPLOAD_NOT_FOUND',
  FILE_TOO_LARGE = 'STORAGE_FILE_TOO_LARGE',
  FILE_TYPE_NOT_ALLOWED = 'STORAGE_FILE_TYPE_NOT_ALLOWED',
  UNAVAILABLE = 'STORAGE_UNAVAILABLE',
}

const MAX_MEGABYTES = MAX_IMAGE_BYTES / (1024 * 1024);
const MAX_DOCUMENT_MEGABYTES = MAX_DOCUMENT_BYTES / (1024 * 1024);

export const storageErrors = {
  uploadNotFound: () =>
    new AppException({
      code: StorageErrorCode.UPLOAD_NOT_FOUND,
      message: 'The uploaded file was not found. Upload it again.',
      status: HttpStatus.BAD_REQUEST,
    }),
  fileTooLarge: (megabytes = MAX_MEGABYTES) =>
    new AppException({
      code: StorageErrorCode.FILE_TOO_LARGE,
      message: `Photos can be at most ${megabytes} MB.`,
      status: HttpStatus.BAD_REQUEST,
    }),
  fileTypeNotAllowed: () =>
    new AppException({
      code: StorageErrorCode.FILE_TYPE_NOT_ALLOWED,
      message: 'Only JPG, PNG and WebP photos are allowed.',
      status: HttpStatus.BAD_REQUEST,
    }),
  documentTooLarge: () =>
    new AppException({
      code: StorageErrorCode.FILE_TOO_LARGE,
      message: `Documents can be at most ${MAX_DOCUMENT_MEGABYTES} MB.`,
      status: HttpStatus.BAD_REQUEST,
    }),
  documentTypeNotAllowed: () =>
    new AppException({
      code: StorageErrorCode.FILE_TYPE_NOT_ALLOWED,
      message: 'Only PDF documents are allowed.',
      status: HttpStatus.BAD_REQUEST,
    }),
  recordFileTypeNotAllowed: () =>
    new AppException({
      code: StorageErrorCode.FILE_TYPE_NOT_ALLOWED,
      message: 'Only PDF, JPG, PNG and WebP files are allowed.',
      status: HttpStatus.BAD_REQUEST,
    }),
  unavailable: () =>
    new AppException({
      code: StorageErrorCode.UNAVAILABLE,
      message: 'File storage is not available. Try again in a moment.',
      status: HttpStatus.SERVICE_UNAVAILABLE,
    }),
};
