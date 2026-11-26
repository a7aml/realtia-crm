-- DropIndex
DROP INDEX "viewings_clientId_idx";

-- AlterTable
ALTER TABLE "viewings" ADD COLUMN     "notes" TEXT;

-- CreateIndex
CREATE INDEX "viewings_clientId_scheduledAt_idx" ON "viewings"("clientId", "scheduledAt");

-- CreateIndex
CREATE INDEX "viewings_scheduledAt_idx" ON "viewings"("scheduledAt");
