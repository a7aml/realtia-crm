-- Contract step of two earlier expand migrations (database_rules §6.3).

-- 1. The single commission rate was copied into saleCommissionRate
--    (20261128090000_split_commission_rates) and is no longer read.
ALTER TABLE "agent_profiles" DROP COLUMN "commissionRate";

-- 2. Every client has a lead source (lead-sources.md §3). Any client still
--    without one gets "Other" (always present, see
--    20261128120000_lead_source_order_and_backfill) before the column
--    becomes required.
UPDATE "clients"
SET "leadSourceId" = (SELECT id FROM "lead_sources" WHERE "isSystem" AND lower(name) = 'other')
WHERE "leadSourceId" IS NULL;

ALTER TABLE "clients" ALTER COLUMN "leadSourceId" SET NOT NULL;

-- A source in use can no longer be deleted (it is deactivated instead), so
-- the database refuses it too rather than clearing the client's source.
ALTER TABLE "clients" DROP CONSTRAINT "clients_leadSourceId_fkey";
ALTER TABLE "clients" ADD CONSTRAINT "clients_leadSourceId_fkey"
  FOREIGN KEY ("leadSourceId") REFERENCES "lead_sources"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
