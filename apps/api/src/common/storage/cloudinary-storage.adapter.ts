import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { type UploadApiResponse, v2 as cloudinary } from 'cloudinary';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  ALLOWED_IMAGE_FORMATS,
  demoFilePath,
  type DocumentFormat,
  isDemoStorageKey,
  STORAGE_FOLDER_PATTERN,
  STORAGE_REQUEST_TIMEOUT_MS,
  UPLOAD_SIGNATURE_TTL_SECONDS,
} from './storage.constants.js';
import { storageErrors } from './storage.errors.js';
import {
  StorageService,
  type StoredAsset,
  type StoredDocument,
  type UploadTicket,
} from './storage.service.js';

/**
 * Originals are uploaded as "authenticated": their URL only works with a
 * signature, so the untouched file (with its EXIF, which may hold GPS
 * location) is never public. Photos are delivered only through signed,
 * transformed URLs; Cloudinary re-encodes those and drops all metadata.
 */
const DELIVERY_TYPE = 'authenticated';
const RESOURCE_TYPE = 'image';
// PDFs are stored as raw files, never as images Cloudinary could render.
const DOCUMENT_RESOURCE_TYPE = 'raw';
const NOT_FOUND_STATUS = 404;
// The last part of every key this adapter issues (randomUUID()).
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// destroy() answers with one of these when the asset is gone.
const DELETED_RESULTS = new Set(['ok', 'not found']);

interface CloudinaryResource {
  public_id: string;
  format: string;
  bytes: number;
  width: number;
  height: number;
}

function httpCodeOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const inner = 'error' in error ? error.error : error;
  if (typeof inner !== 'object' || inner === null) return undefined;
  return 'http_code' in inner && typeof inner.http_code === 'number'
    ? inner.http_code
    : undefined;
}

@Injectable()
export class CloudinaryStorageAdapter extends StorageService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly rootFolder: string;

  constructor(config: AppConfigService) {
    super();
    const settings = config.cloudinary;
    this.cloudName = settings.cloudName;
    this.apiKey = settings.apiKey;
    this.apiSecret = settings.apiSecret;
    // One Cloudinary account can serve several environments.
    this.rootFolder = settings.folder;
    // The SDK reads credentials from its global config; only this class uses it.
    cloudinary.config({
      cloud_name: this.cloudName,
      api_key: this.apiKey,
      api_secret: this.apiSecret,
      secure: true,
      timeout: STORAGE_REQUEST_TIMEOUT_MS,
    });
  }

  createImageUpload(folder: string): UploadTicket {
    if (!STORAGE_FOLDER_PATTERN.test(folder)) {
      throw new Error(`Invalid storage folder: ${folder}`);
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const storageKey = `${this.rootFolder}/${folder}/${randomUUID()}`;
    // Every one of these is covered by the signature, so the browser cannot
    // change the key, the access type or the allowed formats.
    const signed = {
      public_id: storageKey,
      type: DELIVERY_TYPE,
      allowed_formats: ALLOWED_IMAGE_FORMATS.join(','),
      timestamp: String(timestamp),
    };
    const signature = cloudinary.utils.api_sign_request(signed, this.apiSecret);
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cloudName}/${RESOURCE_TYPE}/upload`,
      storageKey,
      fields: { ...signed, api_key: this.apiKey, signature },
      expiresAt: timestamp + UPLOAD_SIGNATURE_TTL_SECONDS,
    };
  }

  isInFolder(storageKey: string, folder: string): boolean {
    const prefix = `${this.rootFolder}/${folder}/`;
    return (
      storageKey.startsWith(prefix) &&
      UUID_PATTERN.test(storageKey.slice(prefix.length))
    );
  }

  async findAsset(storageKey: string): Promise<StoredAsset | null> {
    try {
      const resource = (await cloudinary.api.resource(storageKey, {
        type: DELIVERY_TYPE,
        resource_type: RESOURCE_TYPE,
      })) as CloudinaryResource;
      return {
        storageKey: resource.public_id,
        format: resource.format.toLowerCase(),
        bytes: resource.bytes,
        width: resource.width,
        height: resource.height,
      };
    } catch (error) {
      if (httpCodeOf(error) === NOT_FOUND_STATUS) return null;
      throw storageErrors.unavailable();
    }
  }

  async deleteAsset(storageKey: string): Promise<void> {
    const response = (await cloudinary.uploader.destroy(storageKey, {
      type: DELIVERY_TYPE,
      resource_type: RESOURCE_TYPE,
      invalidate: true,
    })) as { result?: string };
    if (!DELETED_RESULTS.has(response.result ?? '')) {
      throw new Error(`Cloudinary delete failed: ${response.result}`);
    }
  }

  /**
   * Documents (PDFs and images alike) are "raw" files, uploaded as authenticated: there is no public
   * URL, only signed, expiring download links (contracts.md §4). The key
   * is chosen here and keeps the extension, as raw keys must.
   */
  async uploadPrivateDocument(
    folder: string,
    file: Buffer,
    extension: DocumentFormat = 'pdf',
  ): Promise<StoredDocument> {
    if (!STORAGE_FOLDER_PATTERN.test(folder)) {
      throw new Error(`Invalid storage folder: ${folder}`);
    }
    const storageKey = `${this.rootFolder}/${folder}/${randomUUID()}.${extension}`;
    try {
      const result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            public_id: storageKey,
            resource_type: DOCUMENT_RESOURCE_TYPE,
            type: DELIVERY_TYPE,
            overwrite: false,
          },
          (error, response) => {
            if (error || !response) {
              reject(new Error(error?.message ?? 'Empty upload response'));
            } else {
              resolve(response);
            }
          },
        );
        stream.end(file);
      });
      return { storageKey: result.public_id, bytes: result.bytes };
    } catch {
      throw storageErrors.unavailable();
    }
  }

  async uploadPrivateFile(
    folder: string,
    filePath: string,
    extension: 'csv' | 'json',
  ): Promise<StoredDocument> {
    if (!STORAGE_FOLDER_PATTERN.test(folder)) {
      throw new Error(`Invalid storage folder: ${folder}`);
    }
    const storageKey = `${this.rootFolder}/${folder}/${randomUUID()}.${extension}`;
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        public_id: storageKey,
        resource_type: DOCUMENT_RESOURCE_TYPE,
        type: DELIVERY_TYPE,
        overwrite: false,
      });
      return { storageKey: result.public_id, bytes: result.bytes };
    } catch {
      throw storageErrors.unavailable();
    }
  }

  privateDocumentUrl(storageKey: string, ttlSeconds: number): string {
    // A seed document: a static sample file served by the web app.
    if (isDemoStorageKey(storageKey)) return demoFilePath(storageKey);
    return cloudinary.utils.private_download_url(storageKey, '', {
      resource_type: DOCUMENT_RESOURCE_TYPE,
      type: DELIVERY_TYPE,
      expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
      attachment: true,
    });
  }

  async deletePrivateDocument(storageKey: string): Promise<void> {
    // Seed files are not in Cloudinary: nothing to remove.
    if (isDemoStorageKey(storageKey)) return;
    const response = (await cloudinary.uploader.destroy(storageKey, {
      type: DELIVERY_TYPE,
      resource_type: DOCUMENT_RESOURCE_TYPE,
      invalidate: true,
    })) as { result?: string };
    if (!DELETED_RESULTS.has(response.result ?? '')) {
      throw new Error(`Cloudinary delete failed: ${response.result}`);
    }
  }

  imageUrl(storageKey: string, width: number): string {
    return cloudinary.url(storageKey, {
      type: DELIVERY_TYPE,
      sign_url: true,
      secure: true,
      transformation: [
        { width, crop: 'limit', fetch_format: 'auto', quality: 'auto' },
      ],
    });
  }
}
