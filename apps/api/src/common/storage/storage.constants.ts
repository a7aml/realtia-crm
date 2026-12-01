/** Image upload rules (docs/business/storage.md §2). */
export const ALLOWED_IMAGE_FORMATS = ['jpg', 'png', 'webp'] as const;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Private documents (contracts.md §4, documents.md §1): 10 MB at most. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** File formats a record's document may have (documents.md §1). */
export const DOCUMENT_FORMATS = ['pdf', 'jpg', 'png', 'webp'] as const;
export type DocumentFormat = (typeof DOCUMENT_FORMATS)[number];

/** A private document's download link works for this long. */
export const DOCUMENT_URL_TTL_SECONDS = 5 * 60;

/** A signed upload is accepted for this long. */
export const UPLOAD_SIGNATURE_TTL_SECONDS = 60 * 60;

/** Timeout for every call to the provider's API. */
export const STORAGE_REQUEST_TIMEOUT_MS = 10_000;

/** Folder names are built by our code; this keeps them to safe characters. */
export const STORAGE_FOLDER_PATTERN = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;
