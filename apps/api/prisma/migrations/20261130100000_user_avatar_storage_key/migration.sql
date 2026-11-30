-- Profile photos (account.md §2): the column was never used and holds a
-- storage key, not a URL, so it is renamed (no data to move).
ALTER TABLE "users" RENAME COLUMN "avatarUrl" TO "avatarStorageKey";
ALTER TABLE "users" ALTER COLUMN "avatarStorageKey" TYPE VARCHAR(500);
