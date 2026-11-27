import { MAX_DOCUMENT_BYTES } from './storage.constants.js';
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
