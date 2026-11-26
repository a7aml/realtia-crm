import { MAX_IMAGE_BYTES } from './storage.constants.js';
import { StorageErrorCode } from './storage.errors.js';
import type { StoredAsset } from './storage.service.js';
import { findUploadedImageProblem } from './uploaded-image.check.js';

const asset = (overrides: Partial<StoredAsset>): StoredAsset => ({
  storageKey: 'realtia/test/x',
  format: 'jpg',
  bytes: 1024,
  width: 800,
  height: 600,
  ...overrides,
});

describe('findUploadedImageProblem', () => {
  it.each(['jpg', 'png', 'webp', 'PNG'])('accepts %s', (format) => {
    expect(findUploadedImageProblem(asset({ format }))).toBeNull();
  });

  it.each(['gif', 'heic', 'pdf'])('refuses %s', (format) => {
    expect(findUploadedImageProblem(asset({ format }))?.code).toBe(
      StorageErrorCode.FILE_TYPE_NOT_ALLOWED,
    );
  });

  it('accepts exactly 10 MB and refuses one byte more', () => {
    expect(
      findUploadedImageProblem(asset({ bytes: MAX_IMAGE_BYTES })),
    ).toBeNull();
    expect(
      findUploadedImageProblem(asset({ bytes: MAX_IMAGE_BYTES + 1 }))?.code,
    ).toBe(StorageErrorCode.FILE_TOO_LARGE);
  });
});
