-- CreateEnum
CREATE TYPE "PrivacyRequestKind" AS ENUM ('ACCESS', 'ERASURE');

-- CreateEnum
CREATE TYPE "PrivacyRequestStatus" AS ENUM ('PENDING', 'COMPLETED', 'REFUSED', 'CANCELLED', 'FAILED');

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "erasedAt" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "owners" ADD COLUMN     "erasedAt" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "privacy_requests" (
    "id" UUID NOT NULL,
    "kind" "PrivacyRequestKind" NOT NULL,
    "status" "PrivacyRequestStatus" NOT NULL DEFAULT 'PENDING',
    "clientId" UUID,
    "ownerId" UUID,
    "requestedById" UUID,
    "handledById" UUID,
    "refusalReason" VARCHAR(500),
    "storageKey" VARCHAR(500),
    "fileExpiresAt" TIMESTAMPTZ(6),
    "dueAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "privacy_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "privacy_requests_status_dueAt_idx" ON "privacy_requests"("status", "dueAt");

-- CreateIndex
CREATE INDEX "privacy_requests_clientId_idx" ON "privacy_requests"("clientId");

-- CreateIndex
CREATE INDEX "privacy_requests_ownerId_idx" ON "privacy_requests"("ownerId");

-- CreateIndex
CREATE INDEX "privacy_requests_requestedById_createdAt_idx" ON "privacy_requests"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "privacy_requests_createdAt_idx" ON "privacy_requests"("createdAt");

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "owners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- pdpa.md §6: a request is about exactly one client or one owner.
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_one_record"
  CHECK (num_nonnulls("clientId", "ownerId") = 1);

-- A refused request says why; a completed one says when.
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_refusal_reason"
  CHECK ("status" <> 'REFUSED' OR "refusalReason" IS NOT NULL);
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_completed_at"
  CHECK ("status" <> 'COMPLETED' OR "completedAt" IS NOT NULL);

-- One pending request of each kind per record (empty table: plain index).
CREATE UNIQUE INDEX "privacy_requests_pending_client_key"
  ON "privacy_requests" ("clientId", "kind") WHERE "status" = 'PENDING';
CREATE UNIQUE INDEX "privacy_requests_pending_owner_key"
  ON "privacy_requests" ("ownerId", "kind") WHERE "status" = 'PENDING';

-- pdpa.md §3: an erased shell keeps no email or phone. The contact checks
-- allow it; NOT VALID then VALIDATE so writes are not blocked meanwhile.
ALTER TABLE "clients" DROP CONSTRAINT "clients_contact_check";
ALTER TABLE "clients" ADD CONSTRAINT "clients_contact_check"
  CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL OR "erasedAt" IS NOT NULL) NOT VALID;
ALTER TABLE "clients" VALIDATE CONSTRAINT "clients_contact_check";

ALTER TABLE "owners" DROP CONSTRAINT "owners_contact_check";
ALTER TABLE "owners" ADD CONSTRAINT "owners_contact_check"
  CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL OR "erasedAt" IS NOT NULL) NOT VALID;
ALTER TABLE "owners" VALIDATE CONSTRAINT "owners_contact_check";
