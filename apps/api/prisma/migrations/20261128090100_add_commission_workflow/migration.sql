-- Commission workflow (docs/business/commissions.md §2–§4): basis, won date,
-- approval, payment and cancellation details, and the adjustments table.
-- The table is small; plain CREATE INDEX is fine here (database_rules §5.7).

CREATE TYPE "CommissionBasis" AS ENUM ('SALE', 'RENTAL');
CREATE TYPE "CommissionCancelReason" AS ENUM ('DEAL_FELL_THROUGH', 'ERROR', 'OTHER');

ALTER TABLE "commissions"
  ADD COLUMN "basis" "CommissionBasis",
  ADD COLUMN "wonAt" TIMESTAMPTZ(6),
  ADD COLUMN "approvedAt" TIMESTAMPTZ(6),
  ADD COLUMN "approvedById" UUID,
  ADD COLUMN "paidById" UUID,
  ADD COLUMN "paymentReference" VARCHAR(100),
  ADD COLUMN "cancelledAt" TIMESTAMPTZ(6),
  ADD COLUMN "cancelReason" "CommissionCancelReason",
  ADD COLUMN "cancelNote" VARCHAR(500);

-- Backfill existing commissions (decisions): basis from the deal type, won
-- date from the deal; earlier statuses get placeholder details so the new
-- checks hold.
UPDATE "commissions" c
SET "basis" = CASE d."dealType" WHEN 'RENT' THEN 'RENTAL'::"CommissionBasis" ELSE 'SALE'::"CommissionBasis" END,
    "wonAt" = coalesce(d."closedAt", c."createdAt")
FROM "deals" d WHERE d.id = c."dealId";

UPDATE "commissions" SET "approvedAt" = "updatedAt"
WHERE "status" IN ('APPROVED', 'PAID') AND "approvedAt" IS NULL;
UPDATE "commissions"
SET "paidAt" = coalesce("paidAt", "updatedAt"),
    "paymentReference" = coalesce("paymentReference", 'Recorded before payment references')
WHERE "status" = 'PAID';
UPDATE "commissions"
SET "cancelledAt" = "updatedAt", "cancelReason" = 'OTHER',
    "cancelNote" = 'Recorded before cancel reasons'
WHERE "status" = 'CANCELLED';

-- Amounts may be 0 after an adjustment or with a 0% rate (decisions).
ALTER TABLE "commissions" DROP CONSTRAINT "commissions_amount_positive_check";
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_amount_not_negative_check"
  CHECK ("amount" >= 0);

-- A paid commission has its date and reference; a cancelled one its reason
-- (OTHER needs a note).
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_paid_check"
  CHECK ("status" <> 'PAID' OR ("paidAt" IS NOT NULL AND "paymentReference" IS NOT NULL));
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_cancelled_check"
  CHECK ("status" <> 'CANCELLED'
         OR ("cancelReason" IS NOT NULL AND ("cancelReason" <> 'OTHER' OR "cancelNote" IS NOT NULL)));

ALTER TABLE "commissions" ADD CONSTRAINT "commissions_approvedById_fkey"
  FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_paidById_fkey"
  FOREIGN KEY ("paidById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- (agentId, status, wonAt) replaces (agentId, status); (status, wonAt)
-- replaces (status): lists and totals by agent, status and won date.
DROP INDEX "commissions_agentId_status_idx";
DROP INDEX "commissions_status_idx";
CREATE INDEX "commissions_agentId_status_wonAt_idx" ON "commissions"("agentId", "status", "wonAt");
CREATE INDEX "commissions_status_wonAt_idx" ON "commissions"("status", "wonAt");
CREATE INDEX "commissions_wonAt_idx" ON "commissions"("wonAt");

CREATE TABLE "commission_adjustments" (
    "id" UUID NOT NULL,
    "commissionId" UUID NOT NULL,
    "oldAmount" DECIMAL(14,2) NOT NULL,
    "newAmount" DECIMAL(14,2) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "adjustedById" UUID,
    "adjustedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "commission_adjustments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "commission_adjustments_amounts_check" CHECK ("oldAmount" >= 0 AND "newAmount" >= 0)
);
CREATE INDEX "commission_adjustments_commissionId_adjustedAt_idx"
  ON "commission_adjustments"("commissionId", "adjustedAt");
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_commissionId_fkey"
  FOREIGN KEY ("commissionId") REFERENCES "commissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_adjustedById_fkey"
  FOREIGN KEY ("adjustedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
