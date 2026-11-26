-- Custom SQL: trigram index for the admin agents list search
-- (name, email or phone contains the term; docs/business/admin.md §3.3).
-- The query must use exactly this expression:
--   lower("firstName" || ' ' || "lastName" || ' ' || email || ' ' || coalesce(phone, ''))
--   LIKE '%' || lower(term) || '%'
-- Plain CREATE INDEX: there is no production data yet. On a large existing
-- table this would use CONCURRENTLY in its own migration (§5.7).
CREATE INDEX IF NOT EXISTS "users_search_trgm_idx"
  ON "users" USING GIN (
    lower("firstName" || ' ' || "lastName" || ' ' || "email" || ' ' || coalesce("phone", '')) gin_trgm_ops
  );
