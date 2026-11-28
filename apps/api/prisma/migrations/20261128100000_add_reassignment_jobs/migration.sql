-- Reassignment jobs (docs/business/reassignment.md §3): reassignments above
-- 500 records run in the worker; this row tracks progress and the report.
-- CreateEnum
CREATE TYPE "ReassignmentJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "reassignment_jobs" (
    "id" UUID NOT NULL,
    "requestedById" UUID,
    "fromAgentId" UUID,
    "toAgentId" UUID NOT NULL,
    "request" JSONB NOT NULL,
    "status" "ReassignmentJobStatus" NOT NULL DEFAULT 'QUEUED',
    "totalRoots" INTEGER NOT NULL,
    "doneRoots" INTEGER NOT NULL DEFAULT 0,
    "report" JSONB,
    "error" VARCHAR(1000),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMPTZ(6),
    "finishedAt" TIMESTAMPTZ(6),

    CONSTRAINT "reassignment_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reassignment_jobs_fromAgentId_status_idx" ON "reassignment_jobs"("fromAgentId", "status");

-- CreateIndex
CREATE INDEX "reassignment_jobs_createdAt_idx" ON "reassignment_jobs"("createdAt");

-- AddForeignKey
ALTER TABLE "reassignment_jobs" ADD CONSTRAINT "reassignment_jobs_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reassignment_jobs" ADD CONSTRAINT "reassignment_jobs_fromAgentId_fkey" FOREIGN KEY ("fromAgentId") REFERENCES "agent_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reassignment_jobs" ADD CONSTRAINT "reassignment_jobs_toAgentId_fkey" FOREIGN KEY ("toAgentId") REFERENCES "agent_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- At most one queued or running job per source agent (REASSIGN_JOB_RUNNING),
-- also under races.
CREATE UNIQUE INDEX "reassignment_jobs_one_active_per_source_key"
  ON "reassignment_jobs" ("fromAgentId")
  WHERE "status" IN ('QUEUED', 'RUNNING') AND "fromAgentId" IS NOT NULL;

ALTER TABLE "reassignment_jobs" ADD CONSTRAINT "reassignment_jobs_progress_check"
  CHECK ("doneRoots" >= 0 AND "doneRoots" <= "totalRoots");
