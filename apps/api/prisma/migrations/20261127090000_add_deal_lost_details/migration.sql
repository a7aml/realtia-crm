-- Deals pipeline (docs/business/deals.md): lost reasons become an enum, with
-- a note and the stage the deal was lost at; one open deal per client +
-- property.

-- CreateEnum
CREATE TYPE "DealLostReason" AS ENUM ('PRICE', 'CHOSE_OTHER_PROPERTY', 'FINANCING', 'UNRESPONSIVE', 'OWNER_WITHDREW', 'PROPERTY_UNAVAILABLE', 'OTHER');

-- Keep the old free-text reasons: they become OTHER, with the text as the note
-- (decision 2026-11-27). Rename first so no data is dropped.
ALTER TABLE "deals" RENAME COLUMN "lostReason" TO "lostReasonText";
ALTER TABLE "deals"
  ADD COLUMN "lostReason" "DealLostReason",
  ADD COLUMN "lostNote" VARCHAR(500),
  ADD COLUMN "lostAtStage" "DealStage";

UPDATE "deals"
SET "lostReason" = 'OTHER',
    "lostNote" = coalesce(nullif(btrim("lostReasonText"), ''), 'Reason not recorded')
WHERE "stage" = 'LOST' OR "lostReasonText" IS NOT NULL;

-- Old LOST deals have no recorded stage; NEW is the safest place to reopen.
UPDATE "deals" SET "lostAtStage" = 'NEW' WHERE "stage" = 'LOST';
UPDATE "deals" SET "lostReason" = NULL, "lostNote" = NULL WHERE "stage" <> 'LOST';

ALTER TABLE "deals" DROP COLUMN "lostReasonText";

-- A LOST deal has a reason and the stage it was lost at; OTHER needs a note.
-- No other deal carries them.
ALTER TABLE "deals" ADD CONSTRAINT "deals_lost_check" CHECK (
  ("stage" = 'LOST'
     AND "lostReason" IS NOT NULL
     AND "lostAtStage" IS NOT NULL
     AND "lostAtStage" NOT IN ('WON', 'LOST')
     AND ("lostReason" <> 'OTHER' OR "lostNote" IS NOT NULL))
  OR ("stage" <> 'LOST' AND "lostReason" IS NULL AND "lostAtStage" IS NULL)
);

-- (propertyId, stage) replaces (propertyId): other open deals on a property.
DROP INDEX "deals_propertyId_idx";
CREATE INDEX "deals_propertyId_stage_idx" ON "deals"("propertyId", "stage");

-- One open deal per client + property (DEAL_ALREADY_EXISTS, race-safe).
-- The table is small; plain CREATE INDEX is fine here (database_rules §5.7).
CREATE UNIQUE INDEX "deals_open_client_property_key"
  ON "deals" ("clientId", "propertyId")
  WHERE "stage" NOT IN ('WON', 'LOST') AND "deletedAt" IS NULL;
