-- Owners: duplicate guards, search and list indexes (docs/business/owners.md).
-- Custom SQL: partial and expression indexes Prisma cannot express
-- (docs/database_rules.md §5.5). Plain CREATE INDEX: there is no production
-- data yet. On a large existing table each would use CONCURRENTLY in its own
-- migration (§5.7).

-- Replaced by "owners_email_live_key" below (same lookups, case-insensitive).
DROP INDEX "owners_email_idx";

-- Replaced by "owners_search_trgm_idx": owner search now matches name,
-- email and phone with one expression.
DROP INDEX IF EXISTS "owners_name_trgm_idx";

-- Every owner has an email or a phone (owners.md §2).
ALTER TABLE "owners"
  ADD CONSTRAINT "owners_contact_check" CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);

-- Duplicate guards among live owners, across the whole agency (owners.md §3).
-- They make the rule hold under concurrent creates; the API maps a violation
-- to OWNER_DUPLICATE. Emails are stored lower-case; lower() keeps the rule
-- even if a row is written another way. Phones are stored in E.164.
CREATE UNIQUE INDEX "owners_email_live_key"
  ON "owners" (lower("email")) WHERE "deletedAt" IS NULL AND "email" IS NOT NULL;
CREATE UNIQUE INDEX "owners_phone_live_key"
  ON "owners" ("phone") WHERE "deletedAt" IS NULL AND "phone" IS NOT NULL;

-- Serves: owner list search (name, email or phone contains the term).
-- The query must use exactly this expression:
--   lower("firstName" || ' ' || "lastName" || ' ' || coalesce(email, '') || ' ' || coalesce(phone, ''))
--   LIKE '%' || lower(term) || '%'
CREATE INDEX "owners_search_trgm_idx"
  ON "owners" USING GIN (
    lower("firstName" || ' ' || "lastName" || ' ' || coalesce("email", '') || ' ' || coalesce("phone", '')) gin_trgm_ops
  );

-- Serves: an agent's live owners, newest first (agent list).
CREATE INDEX "owners_live_agent_created_idx"
  ON "owners" ("assignedAgentId", "createdAt") WHERE "deletedAt" IS NULL;

-- Serves: all live owners, newest first (admin list without an agent filter).
CREATE INDEX "owners_live_created_idx"
  ON "owners" ("createdAt") WHERE "deletedAt" IS NULL;
