import { Injectable } from '@nestjs/common';
import { StorageService } from '../../common/storage/storage.service.js';
import type { ImageUrlsDto } from './dto/property-responses.dto.js';
import { DEMO_STORAGE_PREFIX } from './properties.types.js';

/** Widths the web app shows: grid card, gallery, full screen. */
const WIDTHS = { thumbnail: 480, medium: 1024, large: 1920 } as const;

/** The stored URL of a photo: what the image row keeps in `url`. */
export const STORED_URL_WIDTH = WIDTHS.large;

export function isDemoKey(storageKey: string): boolean {
  return storageKey.startsWith(DEMO_STORAGE_PREFIX);
}

/**
 * Delivery URLs for a listing photo. Uploaded photos get signed, resized
 * Cloudinary URLs; seed photos (demo/ keys) are static files served by the
 * web app, the same file at every size.
 */
@Injectable()
export class PropertyImageUrls {
  constructor(private readonly storage: StorageService) {}

  for(storageKey: string, storedUrl: string): ImageUrlsDto {
    if (isDemoKey(storageKey)) {
      return { thumbnail: storedUrl, medium: storedUrl, large: storedUrl };
    }
    return {
      thumbnail: this.storage.imageUrl(storageKey, WIDTHS.thumbnail),
      medium: this.storage.imageUrl(storageKey, WIDTHS.medium),
      large: this.storage.imageUrl(storageKey, WIDTHS.large),
    };
  }
}
