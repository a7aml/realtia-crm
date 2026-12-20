import { v2 as cloudinary } from 'cloudinary';
import type { AppConfigService } from '../../config/app-config.service.js';
import { CloudinaryStorageAdapter } from './cloudinary-storage.adapter.js';
import { StorageErrorCode } from './storage.errors.js';

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    utils: {
      api_sign_request: vi.fn(() => 'signed'),
      private_download_url: vi.fn(() => 'https://api.cloudinary.com/download'),
    },
    api: { resource: vi.fn() },
    uploader: { destroy: vi.fn() },
    url: vi.fn(() => 'https://res.cloudinary.com/demo/image/authenticated/x'),
  },
}));

const config = {
  cloudinary: {
    cloudName: 'demo',
    apiKey: 'key',
    apiSecret: 'secret',
    folder: 'realtia/test',
  },
} as unknown as AppConfigService;

describe('CloudinaryStorageAdapter', () => {
  let adapter: CloudinaryStorageAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    adapter = new CloudinaryStorageAdapter(config);
  });

  describe('createImageUpload', () => {
    it('signs a private upload with a key chosen by the server', () => {
      const ticket = adapter.createImageUpload('properties/abc-123');

      expect(ticket.uploadUrl).toBe(
        'https://api.cloudinary.com/v1_1/demo/image/upload',
      );
      expect(ticket.storageKey).toMatch(
        /^realtia\/test\/properties\/abc-123\/[0-9a-f-]{36}$/,
      );
      expect(ticket.fields).toMatchObject({
        public_id: ticket.storageKey,
        type: 'authenticated',
        allowed_formats: 'jpg,png,webp',
        api_key: 'key',
        signature: 'signed',
      });
      const [signedParams, secret] = vi.mocked(
        cloudinary.utils.api_sign_request,
      ).mock.calls[0];
      expect(secret).toBe('secret');
      expect(signedParams).not.toHaveProperty('api_key');
      expect(ticket.expiresAt - Number(ticket.fields.timestamp)).toBe(3600);
    });

    it('refuses a folder with unsafe characters', () => {
      expect(() => adapter.createImageUpload('../other')).toThrow(
        /Invalid storage folder/,
      );
    });

    it('gives every upload its own key', () => {
      const first = adapter.createImageUpload('properties/a');
      const second = adapter.createImageUpload('properties/a');
      expect(first.storageKey).not.toBe(second.storageKey);
    });
  });

  describe('isInFolder', () => {
    it('accepts a key it issued for the folder', () => {
      const { storageKey } = adapter.createImageUpload('properties/p1');
      expect(adapter.isInFolder(storageKey, 'properties/p1')).toBe(true);
    });

    it.each([
      'realtia/test/properties/p2/0190a0b0-0000-7000-8000-000000000000',
      'realtia/other/properties/p1/0190a0b0-0000-7000-8000-000000000000',
      'realtia/test/properties/p1/x/0190a0b0-0000-7000-8000-000000000000',
      'realtia/test/properties/p1/not-a-uuid',
    ])('refuses %s', (key) => {
      expect(adapter.isInFolder(key, 'properties/p1')).toBe(false);
    });
  });

  describe('findAsset', () => {
    it('returns what Cloudinary stored', async () => {
      vi.mocked(cloudinary.api.resource).mockResolvedValue({
        public_id: 'realtia/test/x',
        format: 'JPG',
        bytes: 2048,
        width: 800,
        height: 600,
      });

      await expect(adapter.findAsset('realtia/test/x')).resolves.toEqual({
        storageKey: 'realtia/test/x',
        format: 'jpg',
        bytes: 2048,
        width: 800,
        height: 600,
      });
      expect(cloudinary.api.resource).toHaveBeenCalledWith('realtia/test/x', {
        type: 'authenticated',
        resource_type: 'image',
      });
    });

    it('returns null when the asset does not exist', async () => {
      vi.mocked(cloudinary.api.resource).mockRejectedValue({
        error: { message: 'Resource not found', http_code: 404 },
      });
      await expect(adapter.findAsset('missing')).resolves.toBeNull();
    });

    it('reports other failures as STORAGE_UNAVAILABLE', async () => {
      vi.mocked(cloudinary.api.resource).mockRejectedValue({
        error: { message: 'Server error', http_code: 500 },
      });
      await expect(adapter.findAsset('x')).rejects.toMatchObject({
        code: StorageErrorCode.UNAVAILABLE,
      });
    });
  });

  describe('deleteAsset', () => {
    it.each(['ok', 'not found'])(
      'succeeds when Cloudinary answers %s',
      async (result) => {
        vi.mocked(cloudinary.uploader.destroy).mockResolvedValue({ result });
        await expect(adapter.deleteAsset('x')).resolves.toBeUndefined();
        expect(cloudinary.uploader.destroy).toHaveBeenCalledWith('x', {
          type: 'authenticated',
          resource_type: 'image',
          invalidate: true,
        });
      },
    );

    it('throws on any other answer, so the job is retried', async () => {
      vi.mocked(cloudinary.uploader.destroy).mockResolvedValue({
        result: 'error',
      });
      await expect(adapter.deleteAsset('x')).rejects.toThrow(/delete failed/);
    });
  });

  it('delivers signed, resized images in a modern format', () => {
    adapter.imageUrl('realtia/test/x', 800);
    expect(cloudinary.url).toHaveBeenCalledWith('realtia/test/x', {
      type: 'authenticated',
      sign_url: true,
      secure: true,
      transformation: [
        { width: 800, crop: 'limit', fetch_format: 'auto', quality: 'auto' },
      ],
    });
  });

  describe('seed documents (demo/ keys)', () => {
    it('links to the static sample file instead of Cloudinary', () => {
      expect(
        adapter.privateDocumentUrl('demo/documents/d12/identity.pdf', 300),
      ).toBe('/demo/documents/identity.pdf');
      expect(cloudinary.utils.private_download_url).not.toHaveBeenCalled();
    });

    it('never asks Cloudinary to delete them', async () => {
      await adapter.deletePrivateDocument('demo/documents/d12/identity.pdf');
      expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
    });

    it('still signs a link for a real document', () => {
      expect(
        adapter.privateDocumentUrl(
          'realtia/test/documents/client/c1/x.pdf',
          300,
        ),
      ).toBe('https://api.cloudinary.com/download');
    });
  });
});
