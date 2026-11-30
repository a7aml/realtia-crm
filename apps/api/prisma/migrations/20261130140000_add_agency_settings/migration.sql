-- Agency settings (agency-settings.md): one row, created on first use from env.
-- CreateTable
CREATE TABLE "agency_settings" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "name" VARCHAR(100) NOT NULL,
    "branchName" VARCHAR(100),
    "defaultSaleCommissionRate" DECIMAL(5,2) NOT NULL,
    "defaultRentalCommissionRate" DECIMAL(5,2) NOT NULL,
    "stuckDealDays" SMALLINT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "updatedById" UUID,

    CONSTRAINT "agency_settings_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "agency_settings" ADD CONSTRAINT "agency_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- One agency per installation, and the ranges in agency-settings.md §2.
ALTER TABLE "agency_settings" ADD CONSTRAINT "agency_settings_single_row" CHECK ("id" = 1);
ALTER TABLE "agency_settings" ADD CONSTRAINT "agency_settings_ranges" CHECK (
  char_length(btrim("name")) >= 2
  AND "defaultSaleCommissionRate" BETWEEN 0 AND 100
  AND "defaultRentalCommissionRate" BETWEEN 0 AND 100
  AND "stuckDealDays" BETWEEN 1 AND 90
);
