-- DropIndex
DROP INDEX "activities_createdById_idx";

-- CreateIndex
CREATE INDEX "activities_createdById_occurredAt_idx" ON "activities"("createdById", "occurredAt");
