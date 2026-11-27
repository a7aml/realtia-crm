-- A withdrawn accepted offer keeps the deal's back-step note (deals.md decisions).
ALTER TABLE "offers" ADD COLUMN "note" VARCHAR(500);
