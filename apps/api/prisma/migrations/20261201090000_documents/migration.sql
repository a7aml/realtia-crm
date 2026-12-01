-- Documents module (docs/business/documents.md).

-- Signed contract PDFs are managed by the Contracts module and are read only
-- here. Every document stored before this migration came from it.
ALTER TABLE "documents" ADD COLUMN "contractFile" BOOLEAN NOT NULL DEFAULT false;
UPDATE "documents" SET "contractFile" = true;

-- A document belongs to one record (at most one: a hard-deleted record
-- leaves its documents with none, through ON DELETE SET NULL).
ALTER TABLE "documents" ADD CONSTRAINT "documents_one_record_check"
  CHECK (num_nonnulls("clientId", "ownerId", "propertyId", "dealId") <= 1);

-- The documents pages: newest first, live or deleted.
CREATE INDEX "documents_deletedAt_createdAt_idx" ON "documents"("deletedAt", "createdAt");
CREATE INDEX "documents_uploadedById_idx" ON "documents"("uploadedById");
