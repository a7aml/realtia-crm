-- Messages module (docs/business/messages.md): one conversation per client
-- or owner. Who may read it follows the record (its current agent, its
-- linked portal login), so reassignment and unlinking need no data change.
ALTER TABLE "conversations" ADD COLUMN "clientId" UUID;
ALTER TABLE "conversations" ADD COLUMN "ownerId" UUID;

-- Existing conversations take the record their portal participant is
-- linked to.
UPDATE "conversations" c SET "clientId" = cl.id
FROM "conversation_participants" p JOIN "clients" cl ON cl."userId" = p."userId"
WHERE p."conversationId" = c.id AND c.type = 'AGENT_CLIENT';
UPDATE "conversations" c SET "ownerId" = o.id
FROM "conversation_participants" p JOIN "owners" o ON o."userId" = p."userId"
WHERE p."conversationId" = c.id AND c.type = 'AGENT_OWNER';
-- None should be left without a record; if one is, it cannot be reached.
DELETE FROM "conversations" WHERE "clientId" IS NULL AND "ownerId" IS NULL;

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_one_record_check"
  CHECK (
    ("type" = 'AGENT_CLIENT' AND "clientId" IS NOT NULL AND "ownerId" IS NULL)
    OR ("type" = 'AGENT_OWNER' AND "ownerId" IS NOT NULL AND "clientId" IS NULL)
  );
CREATE UNIQUE INDEX "conversations_clientId_key" ON "conversations"("clientId");
CREATE UNIQUE INDEX "conversations_ownerId_key" ON "conversations"("ownerId");
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "owners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
