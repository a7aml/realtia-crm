-- The audit log page and security events (audit-log.md).
-- AlterTable
ALTER TABLE "audit_logs" ALTER COLUMN "entityId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "audit_logs_action_createdAt_idx" ON "audit_logs"("action", "createdAt");

