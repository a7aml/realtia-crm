-- CSV exports (reports.md §4) and indexes for the reports.
-- CreateEnum
CREATE TYPE "ExportStatus" AS ENUM ('QUEUED', 'RUNNING', 'READY', 'FAILED', 'EXPIRED');

-- DropIndex
DROP INDEX "viewings_scheduledAt_idx";

-- CreateTable
CREATE TABLE "exports" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "reportType" VARCHAR(30) NOT NULL,
    "filters" JSONB NOT NULL,
    "status" "ExportStatus" NOT NULL DEFAULT 'QUEUED',
    "rowCount" INTEGER,
    "storageKey" VARCHAR(500),
    "error" VARCHAR(100),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(6),
    "expiresAt" TIMESTAMPTZ(6),

    CONSTRAINT "exports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exports_userId_createdAt_idx" ON "exports"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "exports_status_expiresAt_idx" ON "exports"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "deals_stage_stageChangedAt_idx" ON "deals"("stage", "stageChangedAt");

-- CreateIndex
CREATE INDEX "deals_closedAt_idx" ON "deals"("closedAt");

-- CreateIndex
CREATE INDEX "viewings_scheduledAt_status_idx" ON "viewings"("scheduledAt", "status");

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A ready export always has its file, row count and expiry; a failed one its error code.
ALTER TABLE "exports" ADD CONSTRAINT "exports_ready_has_file" CHECK (
  "status" <> 'READY' OR ("storageKey" IS NOT NULL AND "rowCount" IS NOT NULL
    AND "completedAt" IS NOT NULL AND "expiresAt" IS NOT NULL)
);
ALTER TABLE "exports" ADD CONSTRAINT "exports_failed_has_error" CHECK (
  "status" <> 'FAILED' OR "error" IS NOT NULL
);
ALTER TABLE "exports" ADD CONSTRAINT "exports_report_type" CHECK (
  "reportType" IN ('sales','pipeline','agents','lead-sources','listings','viewings','commissions')
);
