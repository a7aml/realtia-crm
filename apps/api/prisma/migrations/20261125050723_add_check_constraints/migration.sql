-- Custom SQL: CHECK constraints Prisma cannot express.
-- Source: docs/database_rules.md §4 "Rules the schema cannot express".
-- NULL values pass a CHECK, so optional columns are only checked when set.

-- price > 0
ALTER TABLE "properties"
  ADD CONSTRAINT "properties_price_positive_check" CHECK ("price" > 0);
ALTER TABLE "contracts"
  ADD CONSTRAINT "contracts_price_positive_check" CHECK ("price" > 0);

-- amount > 0
ALTER TABLE "offers"
  ADD CONSTRAINT "offers_amount_positive_check" CHECK ("amount" > 0);
ALTER TABLE "commissions"
  ADD CONSTRAINT "commissions_amount_positive_check" CHECK ("amount" > 0);

-- minBudget <= maxBudget
ALTER TABLE "client_preferences"
  ADD CONSTRAINT "client_preferences_budget_range_check" CHECK ("minBudget" <= "maxBudget");

-- rating BETWEEN 1 AND 5
ALTER TABLE "viewings"
  ADD CONSTRAINT "viewings_rating_range_check" CHECK ("rating" BETWEEN 1 AND 5);

-- endDate > startDate
ALTER TABLE "contracts"
  ADD CONSTRAINT "contracts_date_range_check" CHECK ("endDate" > "startDate");
