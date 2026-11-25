-- Custom SQL: indexes Prisma cannot express (docs/database_rules.md §5.5).
-- Plain CREATE INDEX (not CONCURRENTLY): the tables are empty when this runs,
-- so nothing is locked. Indexes added to existing, large tables later must use
-- CONCURRENTLY in their own migration file (§5.7).

-- Trigram matching for "contains" / fuzzy search (ILIKE '%x%').
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Serves: client search by full name. Query must use the same expression:
--   ("firstName" || ' ' || "lastName") ILIKE '%term%'
CREATE INDEX IF NOT EXISTS "clients_name_trgm_idx"
  ON "clients" USING GIN (("firstName" || ' ' || "lastName") gin_trgm_ops);

-- Serves: owner search by full name (same expression as above).
CREATE INDEX IF NOT EXISTS "owners_name_trgm_idx"
  ON "owners" USING GIN (("firstName" || ' ' || "lastName") gin_trgm_ops);

-- Serves: listing search by title.
CREATE INDEX IF NOT EXISTS "properties_title_trgm_idx"
  ON "properties" USING GIN ("title" gin_trgm_ops);

-- Serves: public listing search on live (not soft-deleted) properties.
CREATE INDEX IF NOT EXISTS "properties_live_status_idx"
  ON "properties" ("status", "listingType", "price") WHERE "deletedAt" IS NULL;

-- Serves: an agent's live clients by status.
CREATE INDEX IF NOT EXISTS "clients_live_agent_idx"
  ON "clients" ("assignedAgentId", "status") WHERE "deletedAt" IS NULL;

-- Serves: a user's unread notifications, newest first.
CREATE INDEX IF NOT EXISTS "notifications_unread_idx"
  ON "notifications" ("userId", "createdAt" DESC) WHERE "readAt" IS NULL;
