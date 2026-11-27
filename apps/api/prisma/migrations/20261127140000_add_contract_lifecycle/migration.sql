-- Contracts (docs/business/contracts.md). The table is small; plain
-- CREATE INDEX is fine here (database_rules §5.7).

ALTER TABLE "contracts"
  ADD COLUMN "terminationReason" VARCHAR(500),
  ADD COLUMN "reminded60At" TIMESTAMPTZ(6),
  ADD COLUMN "reminded30At" TIMESTAMPTZ(6);

-- (status, endDate) and (status, startDate) serve the daily rental jobs;
-- (status, endDate) also covers status-only reads.
DROP INDEX "contracts_status_idx";
CREATE INDEX "contracts_status_endDate_idx" ON "contracts"("status", "endDate");
CREATE INDEX "contracts_status_startDate_idx" ON "contracts"("status", "startDate");

-- A rental has an end date (contracts_date_range_check keeps it after the start).
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_rental_end_check"
  CHECK ("type" <> 'RENTAL' OR "endDate" IS NOT NULL);

-- A terminated contract says why.
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_termination_check"
  CHECK ("status" <> 'TERMINATED' OR "terminationReason" IS NOT NULL);

-- A contract that was signed records when.
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_signed_at_check"
  CHECK ("status" IN ('DRAFT', 'SENT') OR "signedAt" IS NOT NULL);

-- One deal, one current contract document.
-- (contracts.documentId is already unique.)
