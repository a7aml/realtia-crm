-- Global search (docs/business/global-search.md §2, scalability rules §5):
-- properties match on title, address, postal code and district. The same
-- expression is used in the search query, so this index serves it.
CREATE INDEX IF NOT EXISTS "properties_search_trgm_idx" ON "properties" USING GIN (
  lower("title" || ' ' || "addressLine" || ' ' || coalesce("postalCode", '') || ' ' || coalesce("district", '')) gin_trgm_ops
);
