# 0008. File storage (Cloudinary) and the background worker

- Status: accepted
- Date: 2026-11-26
- Business rules: [docs/business/storage.md](../business/storage.md)

## Context

Listing photos must be uploaded without passing through the API, checked by their real content, stripped of EXIF (it may hold GPS location) and delivered resized in modern formats. Deleting a photo must not wait on the provider inside an HTTP request. Private documents will use another provider (R2) later. *(Update: decided otherwise on 2026-11-27. Private documents use Cloudinary with authenticated delivery and short-lived signed URLs; see storage.md §1 and contracts.md §4.)*

## Decision

- **Adapter.** Business code injects `StorageService` (an abstract class, so it is also the Nest injection token). `CloudinaryStorageAdapter` implements it with the official `cloudinary` SDK. Only `StorageModule` names the adapter, so an R2 adapter for documents is a new class, not a change to callers.
- **Signed direct uploads.** The API signs the upload parameters and chooses the storage key (`<CLOUDINARY_FOLDER>/<folder>/<uuid>`, e.g. `realtia/dev/properties/<id>/<uuid>`); the browser cannot change the key, the access type or the allowed formats (jpg, png, webp) without breaking the signature. Signatures are accepted for 1 hour.
- **Private originals.** Uploads use Cloudinary's `authenticated` type: the untouched original (with its EXIF) has no public URL. Photos are delivered only through **signed, transformed** URLs (`c_limit`, `f_auto`, `q_auto`). Cloudinary re-encodes those and drops all metadata, which also removes hidden payloads. The original is kept as uploaded, so the API can check its real size.
- **Confirm step.** After uploading, the browser confirms the key; the API reads the asset from Cloudinary (`findUploadedImageProblem`) and refuses a format or size outside the rules before saving anything.
- **Queue and worker.** BullMQ (`@nestjs/bullmq`) on the shared Redis, keys under `realtia:<env>:bull`. Producers live in the API (`MediaQueueService`); processors run only in the worker process (`src/worker.ts`, `npm run start:worker`), which serves no HTTP and scales apart from the API. Jobs carry IDs and the request id, retry 5 times with exponential backoff, are idempotent (deleting a missing asset succeeds; the job id is derived from the storage key), and finished jobs are trimmed.
- **Config.** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `CLOUDINARY_FOLDER` (one root folder per environment) are required at startup. The web app only gets the public `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`; the key and secret never leave the API. Every provider call has a 10 s timeout.

## Consequences

- Deployment gains a second Railway service from the same image: `npm run start:worker:prod` (`node dist/worker`). Without it, deletions wait in Redis until a worker runs.
- Image URLs carry a signature, so the web app must use the URLs the API returns and cannot build its own transformations.
- A signed upload that is never confirmed stays in Cloudinary (decided: no cleanup for now).
- Local development needs real Cloudinary keys only to upload; everything else, including the tests, runs with placeholders.
- Addendum (properties, 2026-11-26): the web app shows photos with `next/image` in unoptimized mode (signed URLs cannot be rewritten, and the CDN already resizes and converts them). Seed photos are static files in `apps/web/public/demo/properties/` with `demo/` storage keys; the API returns their stored path and never sends them to Cloudinary.
