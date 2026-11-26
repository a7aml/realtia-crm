-- Properties: list indexes and the one-cover rule (docs/business/properties.md).
-- Custom SQL: partial and expression indexes Prisma cannot express
-- (docs/database_rules.md §5.5). Plain CREATE INDEX: there is no production
-- data yet. On a large existing table each would use CONCURRENTLY in its own
-- migration (§5.7).

-- Serves: an agent's live listings, newest first ("Mine" list).
CREATE INDEX "properties_live_agent_created_idx"
  ON "properties" ("agentId", "createdAt") WHERE "deletedAt" IS NULL;

-- Serves: all live listings, newest first (admin list, "All listings").
CREATE INDEX "properties_live_created_idx"
  ON "properties" ("createdAt") WHERE "deletedAt" IS NULL;

-- Serves: the district filter and the districts menu. The query must use
-- exactly this expression: lower("district") = lower(term).
CREATE INDEX "properties_live_district_idx"
  ON "properties" (lower("district")) WHERE "deletedAt" IS NULL;

-- At most one cover photo per property (properties.md §5). The service
-- moves the cover; this makes a second one impossible, even under races.
CREATE UNIQUE INDEX "property_images_one_cover_key"
  ON "property_images" ("propertyId") WHERE "isCover";
