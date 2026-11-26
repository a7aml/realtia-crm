-- Clients: duplicate guards and search (docs/business/clients.md).
-- Custom SQL: partial and expression indexes Prisma cannot express
-- (docs/database_rules.md §5.5). Plain CREATE INDEX: there is no production
-- data yet. Existing rows were checked first: no duplicates, phones in E.164,
-- every client has an email or a phone (Prisma does not run a migration in
-- one transaction, so a failing statement would leave earlier ones applied).

-- Replaced by the unique indexes below (same lookups).
DROP INDEX "clients_email_idx";
DROP INDEX "clients_phone_idx";

-- Replaced by "clients_search_trgm_idx": search matches name, email and phone.
DROP INDEX IF EXISTS "clients_name_trgm_idx";

-- Every client has an email or a phone (clients.md §2).
ALTER TABLE "clients"
  ADD CONSTRAINT "clients_contact_check" CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);

-- Duplicate guards among live clients, across the whole agency (clients.md §3).
-- The API maps a violation to CLIENT_DUPLICATE.
CREATE UNIQUE INDEX "clients_email_live_key"
  ON "clients" (lower("email")) WHERE "deletedAt" IS NULL AND "email" IS NOT NULL;
CREATE UNIQUE INDEX "clients_phone_live_key"
  ON "clients" ("phone") WHERE "deletedAt" IS NULL AND "phone" IS NOT NULL;

-- Serves: client list search (name, email or phone contains the term).
-- The query must use exactly this expression:
--   lower("firstName" || ' ' || "lastName" || ' ' || coalesce(email, '') || ' ' || coalesce(phone, ''))
--   LIKE '%' || lower(term) || '%'
-- Lists by agent and by date already use clients_assignedAgentId_createdAt_idx
-- and clients_createdAt_idx.
CREATE INDEX "clients_search_trgm_idx"
  ON "clients" USING GIN (
    lower("firstName" || ' ' || "lastName" || ' ' || coalesce("email", '') || ' ' || coalesce("phone", '')) gin_trgm_ops
  );
