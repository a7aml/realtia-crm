-- Lead sources (docs/business/lead-sources.md): sort order, the protected
-- "Other" source, case-insensitive names, and every client with a source.
-- Expand step: clients."leadSourceId" stays nullable here; the API requires
-- it from this release and NOT NULL comes in a later migration (§6.3).

ALTER TABLE "lead_sources"
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "isSystem" BOOLEAN NOT NULL DEFAULT false;

-- Keep today's order (by name) as the starting sort order.
UPDATE "lead_sources" s SET "sortOrder" = o.position
FROM (SELECT id, row_number() OVER (ORDER BY name) * 10 AS position FROM "lead_sources") o
WHERE o.id = s.id;

-- "Other" always exists, last, and is protected.
INSERT INTO "lead_sources" ("id", "name", "isActive", "sortOrder", "isSystem", "updatedAt")
SELECT gen_random_uuid(), 'Other', true,
       coalesce((SELECT max("sortOrder") FROM "lead_sources"), 0) + 10, true, now()
WHERE NOT EXISTS (SELECT 1 FROM "lead_sources" WHERE lower(name) = 'other');
UPDATE "lead_sources" SET "isSystem" = true, "isActive" = true WHERE lower(name) = 'other';

-- Backfill: clients without a source get "Other".
UPDATE "clients" SET "leadSourceId" = (SELECT id FROM "lead_sources" WHERE lower(name) = 'other')
WHERE "leadSourceId" IS NULL;

-- Names are unique ignoring case (LEAD_SOURCE_DUPLICATE, race-safe).
CREATE UNIQUE INDEX "lead_sources_name_lower_key" ON "lead_sources" (lower("name"));
CREATE INDEX "lead_sources_sortOrder_idx" ON "lead_sources"("sortOrder");

-- (leadSourceId, createdAt) replaces (leadSourceId): clients of a source in
-- a period (reports).
DROP INDEX "clients_leadSourceId_idx";
CREATE INDEX "clients_leadSourceId_createdAt_idx" ON "clients"("leadSourceId", "createdAt");
