import { AppException } from '../exceptions/app.exception.js';
import { MAX_DOCUMENT_BYTES } from './storage.constants.js';
import { assertPdfDocument, isPdf } from './uploaded-document.check.js';

const pdf = Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj\n');

function codeOf(work: () => void): string | undefined {
  try {
    work();
  } catch (error) {
    if (error instanceof AppException) return error.code;
    throw error;
  }
  return undefined;
}

describe('uploaded document check', () => {
  it('recognises a PDF from its first bytes', () => {
    expect(isPdf(pdf)).toBe(true);
    expect(isPdf(Buffer.from('%PDF-'))).toBe(false);
    expect(isPdf(Buffer.from('<html>%PDF-1.7'))).toBe(false);
    expect(isPdf(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe(
      false,
    );
  });

  it('refuses other types and files over 10 MB', () => {
    expect(
      codeOf(() => assertPdfDocument({ buffer: pdf, size: pdf.length })),
    ).toBeUndefined();
    expect(
      codeOf(() =>
        assertPdfDocument({ buffer: Buffer.from('MZ\x90\x00binary'), size: 9 }),
      ),
    ).toBe('STORAGE_FILE_TYPE_NOT_ALLOWED');
    expect(
      codeOf(() =>
        assertPdfDocument({ buffer: pdf, size: MAX_DOCUMENT_BYTES + 1 }),
      ),
    ).toBe('STORAGE_FILE_TOO_LARGE');
  });
});
