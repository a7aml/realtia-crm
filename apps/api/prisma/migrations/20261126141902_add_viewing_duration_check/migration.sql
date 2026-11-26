-- Viewings last 15 to 180 minutes (docs/business/viewings.md §2). The API
-- checks the same range first. Existing rows were checked: all are 30.
ALTER TABLE "viewings"
  ADD CONSTRAINT "viewings_duration_range_check" CHECK ("durationMinutes" BETWEEN 15 AND 180);
