-- Activities module (docs/business/activities.md).

-- An activity links to at most one record (the API requires exactly one;
-- a hard-deleted record leaves it with none, through ON DELETE SET NULL).
ALTER TABLE "activities" ADD CONSTRAINT "activities_one_record_check"
  CHECK (num_nonnulls("clientId", "ownerId", "propertyId", "dealId") <= 1);

-- A property's activity, newest first (like the other record types).
DROP INDEX "activities_propertyId_idx";
CREATE INDEX "activities_propertyId_occurredAt_idx" ON "activities"("propertyId", "occurredAt");
