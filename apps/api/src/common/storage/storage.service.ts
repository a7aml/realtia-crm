import type { DocumentFormat } from './storage.constants.js';

/**
 * What the browser needs for a direct, signed upload: POST the file as
 * multipart form data to `uploadUrl`, with every entry of `fields`.
 */
export interface UploadTicket {
  uploadUrl: string;
  storageKey: string;
  fields: Record<string, string>;
  /** Unix seconds; the provider refuses the signature after this. */
  expiresAt: number;
}

/** A file the provider really holds, as it reports it. */
export interface StoredAsset {
  storageKey: string;
  /** Lower-case file format detected from the content, e.g. "jpg". */
  format: string;
  bytes: number;
  width: number;
  height: number;
}

/** A private document as the provider stored it. */
export interface StoredDocument {
  storageKey: string;
  bytes: number;
}

/**
 * File storage (Adapter pattern, engineering principles §3). Business code
 * depends only on this; `CloudinaryStorageAdapter` is the implementation.
 * An abstract class so it can be the Nest injection token.
 */
export abstract class StorageService {
  /**
   * Signs a direct image upload into `folder` (e.g. `properties/<id>`).
   * The storage key is chosen here, never by the browser.
   */
  abstract createImageUpload(folder: string): UploadTicket;

  /**
   * True when `storageKey` is a key this service would issue for `folder`,
   * so a browser cannot confirm a file from another folder or tenant.
   */
  abstract isInFolder(storageKey: string, folder: string): boolean;

  /** The asset, or null when the provider has no such file. */
  abstract findAsset(storageKey: string): Promise<StoredAsset | null>;

  /** Idempotent: deleting a missing asset succeeds. */
  abstract deleteAsset(storageKey: string): Promise<void>;

  /** Public delivery URL, resized to `width` and in a modern format. */
  abstract imageUrl(storageKey: string, width: number): string;

  /**
   * Stores a private document (a contract PDF, contracts.md §4, or a record's
   * file, documents.md §1) under `folder`, its key ending in `.extension`.
   * It is never public: it is read only through `privateDocumentUrl`.
   */
  abstract uploadPrivateDocument(
    folder: string,
    file: Buffer,
    extension?: DocumentFormat,
  ): Promise<StoredDocument>;

  /**
   * Stores a private file from disk (a CSV export, reports.md §4, or a
   * personal data copy, pdpa.md §2) under
   * `folder`, its key ending in `.extension`. Read only through
   * `privateDocumentUrl`, removed with `deletePrivateDocument`.
   */
  abstract uploadPrivateFile(
    folder: string,
    filePath: string,
    extension: 'csv' | 'json',
  ): Promise<StoredDocument>;

  /** A signed download link that stops working after `ttlSeconds`. */
  abstract privateDocumentUrl(storageKey: string, ttlSeconds: number): string;

  /** Idempotent: deleting a missing document succeeds. */
  abstract deletePrivateDocument(storageKey: string): Promise<void>;
}
