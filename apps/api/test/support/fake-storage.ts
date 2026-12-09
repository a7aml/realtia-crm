import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { DocumentFormat } from '../../src/common/storage/storage.constants.js';
import type {
  StorageService,
  StoredAsset,
  StoredDocument,
  UploadTicket,
} from '../../src/common/storage/storage.service.js';

const ROOT = 'realtia/test';

/**
 * In-memory stand-in for Cloudinary. `upload()` plays the browser's direct
 * upload: only uploaded keys are found when the API checks them.
 */
export class FakeStorage implements StorageService {
  private readonly assets = new Map<string, StoredAsset>();

  createImageUpload(folder: string): UploadTicket {
    const storageKey = `${ROOT}/${folder}/${randomUUID()}`;
    return {
      uploadUrl: 'https://upload.test/image/upload',
      storageKey,
      fields: { public_id: storageKey, signature: 'test' },
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    };
  }

  isInFolder(storageKey: string, folder: string): boolean {
    return storageKey.startsWith(`${ROOT}/${folder}/`);
  }

  upload(storageKey: string, asset: Partial<StoredAsset> = {}): void {
    this.assets.set(storageKey, {
      storageKey,
      format: 'jpg',
      bytes: 50_000,
      width: 1600,
      height: 1200,
      ...asset,
    });
  }

  findAsset(storageKey: string): Promise<StoredAsset | null> {
    return Promise.resolve(this.assets.get(storageKey) ?? null);
  }

  deleteAsset(storageKey: string): Promise<void> {
    this.assets.delete(storageKey);
    return Promise.resolve();
  }

  imageUrl(storageKey: string, width: number): string {
    return `https://img.test/${storageKey}?w=${width}`;
  }

  /** Private documents held, by key. */
  readonly documents = new Map<string, Buffer>();

  uploadPrivateDocument(
    folder: string,
    file: Buffer,
    extension: DocumentFormat = 'pdf',
  ): Promise<StoredDocument> {
    const storageKey = `${ROOT}/${folder}/${randomUUID()}.${extension}`;
    this.documents.set(storageKey, file);
    return Promise.resolve({ storageKey, bytes: file.length });
  }

  async uploadPrivateFile(
    folder: string,
    filePath: string,
    extension: 'csv' | 'json',
  ): Promise<StoredDocument> {
    const file = await readFile(filePath);
    const storageKey = `${ROOT}/${folder}/${randomUUID()}.${extension}`;
    this.documents.set(storageKey, file);
    return { storageKey, bytes: file.length };
  }

  privateDocumentUrl(storageKey: string, ttlSeconds: number): string {
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    return `https://files.test/${storageKey}?expires_at=${expires}&signature=test`;
  }

  deletePrivateDocument(storageKey: string): Promise<void> {
    this.documents.delete(storageKey);
    return Promise.resolve();
  }

  reset(): void {
    this.assets.clear();
    this.documents.clear();
  }
}
