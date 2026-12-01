-- In-app notifications (notifications.md): new types, links and duplicate protection.
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'REASSIGNMENT';
ALTER TYPE "NotificationType" ADD VALUE 'COMMISSION_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE 'EXPORT_UPDATED';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "dedupeKey" VARCHAR(200),
ADD COLUMN     "link" VARCHAR(300);

-- CreateIndex
CREATE INDEX "notifications_createdAt_idx" ON "notifications"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_userId_dedupeKey_key" ON "notifications"("userId", "dedupeKey");

