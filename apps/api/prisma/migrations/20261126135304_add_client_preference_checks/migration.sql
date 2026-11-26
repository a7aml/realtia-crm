-- Client preferences: ranges enforced by the database too (security rules §14,
-- decision 2026-11-26: min <= max for budget, bedrooms and size). The budget
-- range check already exists (add_check_constraints). Existing rows were
-- checked first: none violate these.

ALTER TABLE "client_preferences"
  ADD CONSTRAINT "client_preferences_bedrooms_range_check" CHECK ("minBedrooms" <= "maxBedrooms"),
  ADD CONSTRAINT "client_preferences_size_range_check" CHECK ("minSizeSqm" <= "maxSizeSqm"),
  ADD CONSTRAINT "client_preferences_budget_positive_check" CHECK ("minBudget" >= 0 AND "maxBudget" >= 0),
  ADD CONSTRAINT "client_preferences_rooms_positive_check" CHECK ("minBedrooms" >= 0 AND "maxBedrooms" >= 0 AND "minBathrooms" >= 0),
  ADD CONSTRAINT "client_preferences_size_positive_check" CHECK ("minSizeSqm" > 0 AND "maxSizeSqm" > 0),
  ADD CONSTRAINT "client_preferences_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
