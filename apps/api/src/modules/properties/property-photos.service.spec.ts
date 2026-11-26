import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import type { MediaQueueService } from '../../common/storage/media-queue.service.js';
import { StorageErrorCode } from '../../common/storage/storage.errors.js';
import type {
  StorageService,
  StoredAsset,
} from '../../common/storage/storage.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { PropertyErrorCode } from './properties.errors.js';
import { property } from '../../../test/support/property-fixtures.js';
import type {
  PropertyImageRecord,
  PropertyRecord,
} from './properties.types.js';
import type { PropertyAccess } from './property-access.service.js';
import { PropertyPhotosService } from './property-photos.service.js';

const TX = {} as DbClient;
const USER = { id: 'user-1', role: UserRole.AGENT } as AuthUser;
const CONTEXT: RequestContext = {
  actorId: 'user-1',
  requestId: 'req-1',
  ipAddress: null,
};
const KEY = 'realtia/test/properties/p1/0190a0b0-0000-7000-8000-000000000001';
const ASSET: StoredAsset = {
  storageKey: KEY,
  format: 'jpg',
  bytes: 2048,
  width: 800,
  height: 600,
};

const photo = (
  id: string,
  isCover: boolean,
  storageKey = `realtia/test/properties/p1/${id}`,
): PropertyImageRecord => ({
  id,
  storageKey,
  url: 'https://example.com/x',
  sortOrder: 0,
  isCover,
});

function setup(listing: PropertyRecord) {
  const access = {
    withOwnListing: vi.fn(
      (
        _user: AuthUser,
        _id: string,
        work: (p: PropertyRecord, tx: DbClient, agentId: string) => unknown,
      ) => Promise.resolve(work(listing, TX, 'profile-1')),
    ),
    reload: vi.fn().mockResolvedValue(listing),
    record: vi.fn().mockResolvedValue(undefined),
    toOwnDetail: vi.fn().mockReturnValue({ id: listing.id }),
  };
  const photos = {
    create: vi.fn().mockResolvedValue('new-photo'),
    setOrder: vi.fn(),
    setCover: vi.fn(),
    delete: vi.fn(),
  };
  const storage = {
    isInFolder: vi.fn().mockReturnValue(true),
    findAsset: vi.fn().mockResolvedValue(ASSET),
    imageUrl: vi.fn().mockReturnValue('https://res.cloudinary.com/x'),
    createImageUpload: vi.fn(),
  };
  const mediaQueue = { enqueueAssetDeletion: vi.fn() };
  const service = new PropertyPhotosService(
    access as unknown as PropertyAccess,
    photos,
    storage as unknown as StorageService,
    mediaQueue as unknown as MediaQueueService,
  );
  return { service, access, photos, storage, mediaQueue };
}

describe('PropertyPhotosService', () => {
  describe('confirm', () => {
    it('saves the first photo as the cover and audits it', async () => {
      const { service, photos, access } = setup(property({ images: [] }));

      await service.confirm(USER, 'p1', KEY, CONTEXT);

      expect(photos.create).toHaveBeenCalledWith(
        expect.objectContaining({
          propertyId: 'p1',
          storageKey: KEY,
          sortOrder: 0,
          isCover: true,
        }),
        TX,
      );
      expect(access.record).toHaveBeenCalledWith(
        CONTEXT,
        'property.photo_added',
        expect.objectContaining({ id: 'p1' }),
        TX,
      );
    });

    it('refuses a key from another folder and leaves the file alone', async () => {
      const { service, storage, mediaQueue } = setup(property());
      storage.isInFolder.mockReturnValue(false);

      await expect(
        service.confirm(USER, 'p1', 'realtia/test/properties/p2/x', CONTEXT),
      ).rejects.toMatchObject({ code: StorageErrorCode.UPLOAD_NOT_FOUND });
      expect(storage.findAsset).not.toHaveBeenCalled();
      expect(mediaQueue.enqueueAssetDeletion).not.toHaveBeenCalled();
    });

    it('refuses an upload that never arrived', async () => {
      const { service, storage } = setup(property());
      storage.findAsset.mockResolvedValue(null);
      await expect(
        service.confirm(USER, 'p1', KEY, CONTEXT),
      ).rejects.toMatchObject({ code: StorageErrorCode.UPLOAD_NOT_FOUND });
    });

    it('removes a file that breaks the rules', async () => {
      const { service, storage, mediaQueue, photos } = setup(property());
      storage.findAsset.mockResolvedValue({ ...ASSET, format: 'gif' });

      await expect(
        service.confirm(USER, 'p1', KEY, CONTEXT),
      ).rejects.toMatchObject({ code: StorageErrorCode.FILE_TYPE_NOT_ALLOWED });
      expect(mediaQueue.enqueueAssetDeletion).toHaveBeenCalledWith(
        KEY,
        'req-1',
      );
      expect(photos.create).not.toHaveBeenCalled();
    });

    it('removes the file when the listing is already full', async () => {
      const full = Array.from({ length: 20 }, (_, index) =>
        photo(`p${index}`, index === 0),
      );
      const { service, mediaQueue } = setup(property({ images: full }));

      await expect(
        service.confirm(USER, 'p1', KEY, CONTEXT),
      ).rejects.toMatchObject({ code: PropertyErrorCode.PHOTO_LIMIT });
      expect(mediaQueue.enqueueAssetDeletion).toHaveBeenCalledWith(
        KEY,
        'req-1',
      );
    });

    it('treats a second confirm of the same file as done, never deleting it', async () => {
      const { service, photos, mediaQueue } = setup(
        property({ images: [photo('a', true, KEY)] }),
      );

      await service.confirm(USER, 'p1', KEY, CONTEXT);

      expect(photos.create).not.toHaveBeenCalled();
      expect(mediaQueue.enqueueAssetDeletion).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('moves the cover to the next photo and removes the file', async () => {
      const { service, photos, mediaQueue } = setup(
        property({ images: [photo('a', true), photo('b', false)] }),
      );

      await service.remove(USER, 'p1', 'a', CONTEXT);

      expect(photos.delete).toHaveBeenCalledWith('a', TX);
      expect(photos.setCover).toHaveBeenCalledWith('p1', 'b', TX);
      expect(mediaQueue.enqueueAssetDeletion).toHaveBeenCalledWith(
        'realtia/test/properties/p1/a',
        'req-1',
      );
    });

    it('keeps a seed photo file: it is not in storage', async () => {
      const { service, mediaQueue } = setup(
        property({
          images: [
            photo('a', true, 'demo/properties/x/1.png'),
            photo('b', false),
          ],
        }),
      );
      await service.remove(USER, 'p1', 'a', CONTEXT);
      expect(mediaQueue.enqueueAssetDeletion).not.toHaveBeenCalled();
    });

    it("refuses another listing's photo", async () => {
      const { service, photos } = setup(property());
      await expect(
        service.remove(USER, 'p1', 'unknown', CONTEXT),
      ).rejects.toMatchObject({ code: PropertyErrorCode.PHOTO_NOT_FOUND });
      expect(photos.delete).not.toHaveBeenCalled();
    });
  });
});
