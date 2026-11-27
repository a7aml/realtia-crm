# Business Rules: File Storage

Source of truth for file storage. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-26). Decisions approved by the owner (2026-11-26).

---

## 1. Provider

- Listing photos are stored in **Cloudinary**.
- Business code depends only on a `StorageService` interface (Adapter pattern). `CloudinaryStorageAdapter` is the first implementation.
- Private documents (signed contracts) are stored in **Cloudinary** with authenticated (private) delivery, through the same interface (contracts.md §4, decision 2026-11-27). They are downloaded only through short-lived signed URLs.

## 2. Uploads

- **Signed direct uploads:** the browser asks the API for an upload signature and uploads straight to Cloudinary. The file never passes through the API.
- **Allowed types:** jpg, png, webp. **Max size:** 10 MB per file. **Max photos:** 20 per property.
- **EXIF metadata is stripped.** Photos are delivered resized, as WebP/AVIF, through Cloudinary transformations.
- **Confirm step:** after the upload, the browser confirms it to the API. The API checks that the asset really exists in Cloudinary before it saves the `PropertyImage` row.

## 3. Deleting

- Deleting a photo removes the database row at once. Removing the file from Cloudinary is done by a **queue job**, outside the request.

## 4. Configuration

- Cloudinary credentials come from environment variables, validated at startup, and listed in `.env.example` with fake values.

## 5. Access

- Only the agent who owns the property can request upload signatures and confirm, reorder, set the cover of, or delete its photos (see properties.md).
- Every photo write creates an `AuditLog` row.

## Decisions

- Uploads that were signed but never confirmed are not cleaned up for now.
