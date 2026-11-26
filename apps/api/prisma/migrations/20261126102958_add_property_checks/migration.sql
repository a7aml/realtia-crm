-- Properties: sane values enforced by the database too (security rules §14).
-- The API validates the same ranges first, with friendly messages.
-- Existing rows were checked before adding these (none violate them).

ALTER TABLE "properties"
  ADD CONSTRAINT "properties_bedrooms_check" CHECK ("bedrooms" >= 0),
  ADD CONSTRAINT "properties_bathrooms_check" CHECK ("bathrooms" >= 0),
  ADD CONSTRAINT "properties_size_positive_check" CHECK ("sizeSqm" > 0),
  ADD CONSTRAINT "properties_year_built_check" CHECK ("yearBuilt" BETWEEN 1800 AND 2100),
  ADD CONSTRAINT "properties_latitude_check" CHECK ("latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "properties_longitude_check" CHECK ("longitude" BETWEEN -180 AND 180);
