-- Offers (docs/business/offers.md). The table is small; plain CREATE INDEX
-- is fine here (database_rules §5.7).

-- Serves: offers of a deal by status (requirements, the offer chain).
CREATE INDEX "offers_dealId_status_idx" ON "offers"("dealId", "status");

-- One PENDING offer per deal (OFFER_PENDING_EXISTS, race-safe).
CREATE UNIQUE INDEX "offers_one_pending_per_deal_key"
  ON "offers" ("dealId") WHERE "status" = 'PENDING';

-- One ACCEPTED offer per deal.
CREATE UNIQUE INDEX "offers_one_accepted_per_deal_key"
  ON "offers" ("dealId") WHERE "status" = 'ACCEPTED';

-- Serves: the expiry job (pending offers past their expiry).
CREATE INDEX "offers_pending_expiry_idx"
  ON "offers" ("expiresAt") WHERE "status" = 'PENDING' AND "expiresAt" IS NOT NULL;
