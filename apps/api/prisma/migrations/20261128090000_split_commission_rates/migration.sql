-- Commission rates (docs/business/commissions.md §1): a sale rate and a
-- rental rate per agent. Expand step: the old "commissionRate" is copied into
-- the sale rate and stays (no longer read) until a later migration drops it
-- (database_rules §6.3).
ALTER TABLE "agent_profiles"
  ADD COLUMN "saleCommissionRate" DECIMAL(5,2),
  ADD COLUMN "rentalCommissionRate" DECIMAL(5,2);

UPDATE "agent_profiles" SET "saleCommissionRate" = "commissionRate"
WHERE "commissionRate" IS NOT NULL;

-- Rates are percents: 0 to 100 (100 = one month's rent for rentals).
ALTER TABLE "agent_profiles" ADD CONSTRAINT "agent_profiles_commission_rates_check"
  CHECK (("saleCommissionRate" IS NULL OR "saleCommissionRate" BETWEEN 0 AND 100)
     AND ("rentalCommissionRate" IS NULL OR "rentalCommissionRate" BETWEEN 0 AND 100));
