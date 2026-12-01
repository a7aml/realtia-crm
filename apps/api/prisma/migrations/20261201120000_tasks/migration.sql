-- Tasks module (docs/business/tasks.md).

-- A task links to at most one record (§1; none means General).
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_one_record_check"
  CHECK (num_nonnulls("clientId", "ownerId", "propertyId", "dealId") <= 1);

-- "Created by me" (§3: agents see tasks assigned to or created by them).
CREATE INDEX "tasks_createdById_idx" ON "tasks"("createdById");
