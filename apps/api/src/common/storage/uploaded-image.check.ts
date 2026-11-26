import type { AppException } from '../exceptions/app.exception.js';
import { ALLOWED_IMAGE_FORMATS, MAX_IMAGE_BYTES } from './storage.constants.js';
import { storageErrors } from './storage.errors.js';
import type { StoredAsset } from './storage.service.js';

const ALLOWED = new Set<string>(ALLOWED_IMAGE_FORMATS);

/**
 * Checks an uploaded image as the provider stored it: the format comes from
 * the file content, not the name or the browser's Content-Type. Returns the
 * error to throw, or null when the image is acceptable.
 */
export function findUploadedImageProblem(
  asset: StoredAsset,
): AppException | null {
  if (!ALLOWED.has(asset.format.toLowerCase())) {
    return storageErrors.fileTypeNotAllowed();
  }
  if (asset.bytes > MAX_IMAGE_BYTES) {
    return storageErrors.fileTooLarge();
  }
  return null;
}
