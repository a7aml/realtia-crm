import {
  type DocumentFormat,
  MAX_DOCUMENT_BYTES,
} from './storage.constants.js';
import { storageErrors } from './storage.errors.js';

/** Every PDF starts with these bytes ("%PDF-"), whatever its name says. */
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');

export function isPdf(file: Buffer): boolean {
  return (
    file.length > PDF_SIGNATURE.length &&
    file.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE)
  );
}

/**
 * contracts.md §4: PDF only, checked from the content (magic bytes), never
 * from the file name or the browser's content type; at most 10 MB.
 */
export function assertPdfDocument(file: {
  buffer: Buffer;
  size: number;
}): void {
  if (file.size > MAX_DOCUMENT_BYTES) throw storageErrors.documentTooLarge();
  if (!isPdf(file.buffer)) throw storageErrors.documentTypeNotAllowed();
}

const JPG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const startsWith = (file: Buffer, signature: Buffer, at = 0) =>
  file.length >= at + signature.length &&
  file.subarray(at, at + signature.length).equals(signature);

/** "RIFF", four size bytes, then "WEBP". */
const isWebp = (file: Buffer) =>
  startsWith(file, Buffer.from('RIFF', 'ascii')) &&
  startsWith(file, Buffer.from('WEBP', 'ascii'), 8);

/** The real format of a file, from its first bytes, or null. */
export function documentFormatOf(file: Buffer): DocumentFormat | null {
  if (isPdf(file)) return 'pdf';
  if (startsWith(file, JPG_SIGNATURE)) return 'jpg';
  if (startsWith(file, PNG_SIGNATURE)) return 'png';
  if (isWebp(file)) return 'webp';
  return null;
}

/**
 * documents.md §1: PDF, JPG, PNG or WebP, checked from the content (never
 * the file name or the browser's content type); at most 10 MB.
 */
export function assertRecordDocument(file: {
  buffer: Buffer;
  size: number;
}): DocumentFormat {
  if (file.size > MAX_DOCUMENT_BYTES) throw storageErrors.documentTooLarge();
  const format = documentFormatOf(file.buffer);
  if (!format) throw storageErrors.recordFileTypeNotAllowed();
  return format;
}
