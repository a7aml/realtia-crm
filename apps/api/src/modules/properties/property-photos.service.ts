import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { MediaQueueService } from '../../common/storage/media-queue.service.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { storageErrors } from '../../common/storage/storage.errors.js';
import { findUploadedImageProblem } from '../../common/storage/uploaded-image.check.js';
import type {
  PropertyDetailDto,
  UploadTicketDto,
} from './dto/property-responses.dto.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { PropertyAccess } from './property-access.service.js';
import { isDemoKey, STORED_URL_WIDTH } from './property-image-urls.js';
import { PropertyPhotosRepository } from './property-photos.repository.js';
import { PropertyErrorCode, propertyErrors } from './properties.errors.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { propertiesPolicy } from './properties.policy.js';
import type { PropertyRecord } from './properties.types.js';

const folderOf = (propertyId: string) => `properties/${propertyId}`;

/** Listing photos (properties.md §5, storage.md). Agents, own listings only. */
@Injectable()
export class PropertyPhotosService {
  constructor(
    private readonly access: PropertyAccess,
    private readonly photos: PropertyPhotosRepository,
    private readonly storage: StorageService,
    private readonly mediaQueue: MediaQueueService,
  ) {}

  /** A signed direct upload into the listing's folder (storage.md §2). */
  async createUploadTicket(
    user: AuthUser,
    id: string,
  ): Promise<UploadTicketDto> {
    return this.access.withOwnListing(user, id, (property) => {
      propertiesPolicy.assertEditable(property.status);
      propertiesPolicy.assertCanAddPhoto(property.images.length);
      return Promise.resolve(this.storage.createImageUpload(folderOf(id)));
    });
  }

  /**
   * Saves an uploaded photo after checking the real file (storage.md §2).
   * A file that breaks the rules is removed from storage by a queue job.
   */
  async confirm(
    user: AuthUser,
    id: string,
    storageKey: string,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    // Reveal nothing about other listings, then check the key is this one's.
    await this.access.withOwnListing(user, id, () => Promise.resolve());
    if (!this.storage.isInFolder(storageKey, folderOf(id))) {
      throw storageErrors.uploadNotFound();
    }
    // The provider call happens outside any transaction (scalability §7).
    const asset = await this.storage.findAsset(storageKey);
    if (!asset) throw storageErrors.uploadNotFound();
    const problem = findUploadedImageProblem(asset);
    if (problem) {
      await this.discard(storageKey, context);
      throw problem;
    }
    try {
      return await this.save(user, id, storageKey, context);
    } catch (error) {
      // Refused by a rule: the file will never be used.
      if (isRefusal(error)) await this.discard(storageKey, context);
      throw error;
    }
  }

  async reorder(
    user: AuthUser,
    id: string,
    photoIds: string[],
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.write(user, id, context, 'property.photos_reordered', {
      run: async (property, tx) => {
        propertiesPolicy.assertCompleteOrder(property.images, photoIds);
        await this.photos.setOrder(photoIds, tx);
      },
    });
  }

  async setCover(
    user: AuthUser,
    id: string,
    photoId: string,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.write(user, id, context, 'property.cover_changed', {
      run: async (property, tx) => {
        assertPhotoOf(property, photoId);
        await this.photos.setCover(id, photoId, tx);
      },
    });
  }

  /** The next photo becomes the cover; the file is removed by the worker. */
  async remove(
    user: AuthUser,
    id: string,
    photoId: string,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    let removedKey = '';
    const detail = await this.write(
      user,
      id,
      context,
      'property.photo_removed',
      {
        run: async (property, tx) => {
          const photo = assertPhotoOf(property, photoId);
          propertiesPolicy.assertCanRemovePhoto(
            property.status,
            property.images.length,
          );
          await this.photos.delete(photoId, tx);
          const next = property.images.find((image) => image.id !== photoId);
          if (photo.isCover && next)
            await this.photos.setCover(id, next.id, tx);
          removedKey = photo.storageKey;
        },
      },
    );
    await this.discard(removedKey, context);
    return detail;
  }

  private save(
    user: AuthUser,
    id: string,
    storageKey: string,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.write(user, id, context, 'property.photo_added', {
      run: async (property, tx) => {
        // Confirmed twice (retry, double click): already saved, nothing to do.
        if (property.images.some((image) => image.storageKey === storageKey)) {
          return;
        }
        propertiesPolicy.assertCanAddPhoto(property.images.length);
        const lastOrder = Math.max(
          -1,
          ...property.images.map((image) => image.sortOrder),
        );
        await this.photos.create(
          {
            propertyId: id,
            storageKey,
            url: this.storage.imageUrl(storageKey, STORED_URL_WIDTH),
            sortOrder: lastOrder + 1,
            // The first photo becomes the cover (decision 2026-11-26).
            isCover: property.images.length === 0,
          },
          tx,
        );
      },
    });
  }

  /** Locked listing → change → audit → fresh detail, in one transaction. */
  private async write(
    user: AuthUser,
    id: string,
    context: RequestContext,
    action: string,
    change: {
      run: (property: PropertyRecord, tx: DbClient) => Promise<void>;
    },
  ): Promise<PropertyDetailDto> {
    const property = await this.access.withOwnListing(
      user,
      id,
      async (before, tx) => {
        propertiesPolicy.assertEditable(before.status);
        await change.run(before, tx);
        const after = await this.access.reload(id, tx);
        await this.access.record(context, action, { id, before, after }, tx);
        return after;
      },
    );
    return this.access.toOwnDetail(property);
  }

  /** Seed photos are static files: nothing to remove from storage. */
  private async discard(
    storageKey: string,
    context: RequestContext,
  ): Promise<void> {
    if (!storageKey || isDemoKey(storageKey)) return;
    await this.mediaQueue.enqueueAssetDeletion(storageKey, context.requestId);
  }
}

const REFUSALS = new Set<string>([
  PropertyErrorCode.PHOTO_LIMIT,
  PropertyErrorCode.READ_ONLY,
]);

function isRefusal(error: unknown): boolean {
  return error instanceof AppException && REFUSALS.has(error.code);
}

function assertPhotoOf(property: PropertyRecord, photoId: string) {
  const photo = property.images.find((image) => image.id === photoId);
  if (!photo) throw propertyErrors.photoNotFound();
  return photo;
}
