import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { NewPropertyImage } from './properties.types.js';

/**
 * Photo rows of a listing. Every call runs inside the transaction that
 * holds the listing's row lock (PropertiesRepository.lockOwn).
 */
@Injectable()
export class PropertyPhotosRepository {
  async create(image: NewPropertyImage, db: DbClient): Promise<string> {
    const { id } = await db.propertyImage.create({
      data: image,
      select: { id: true },
    });
    return id;
  }

  /** Index order = new sort order. A listing has at most 20 photos. */
  async setOrder(photoIds: string[], db: DbClient): Promise<void> {
    for (const [sortOrder, id] of photoIds.entries()) {
      await db.propertyImage.update({ where: { id }, data: { sortOrder } });
    }
  }

  /**
   * Clears the old cover first: property_images_one_cover_key allows one
   * cover per listing at any moment.
   */
  async setCover(
    propertyId: string,
    photoId: string,
    db: DbClient,
  ): Promise<void> {
    await db.propertyImage.updateMany({
      where: { propertyId, isCover: true },
      data: { isCover: false },
    });
    await db.propertyImage.update({
      where: { id: photoId },
      data: { isCover: true },
    });
  }

  async delete(photoId: string, db: DbClient): Promise<void> {
    await db.propertyImage.delete({ where: { id: photoId } });
  }
}
