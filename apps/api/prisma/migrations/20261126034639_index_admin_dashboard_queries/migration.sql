-- Indexes for the admin dashboard and agents list (docs/business/admin.md).
-- The (agentId, stage, closedAt) index replaces (agentId, stage); it is
-- created before the old one is dropped so queries always have an index.

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "clients_createdAt_idx" ON "clients"("createdAt");

-- CreateIndex
CREATE INDEX "clients_assignedAgentId_createdAt_idx" ON "clients"("assignedAgentId", "createdAt");

-- CreateIndex
CREATE INDEX "commissions_status_idx" ON "commissions"("status");

-- CreateIndex
CREATE INDEX "deals_agentId_stage_closedAt_idx" ON "deals"("agentId", "stage", "closedAt");

-- CreateIndex
CREATE INDEX "deals_stage_closedAt_idx" ON "deals"("stage", "closedAt");

-- DropIndex (covered by deals_agentId_stage_closedAt_idx)
DROP INDEX "deals_agentId_stage_idx";
