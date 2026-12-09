-- Chat message actions: edit, delete for everyone, delete for me, clear chat.
-- In development TypeORM applies this automatically (synchronize). Run it once
-- in production, where synchronize is off. Existing messages are unaffected:
-- the new columns are empty and nobody has hidden or cleared anything yet.

ALTER TABLE messages ADD COLUMN IF NOT EXISTS "editedAt" timestamp NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS "deletedAt" timestamp NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS "deletedById" uuid NULL
  REFERENCES users("id") ON DELETE SET NULL;

-- "Delete for me": one row per hidden message and user.
CREATE TABLE IF NOT EXISTS message_hidden (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "messageId" uuid NOT NULL REFERENCES messages("id") ON DELETE CASCADE,
  "userId" uuid NOT NULL REFERENCES users("id") ON DELETE CASCADE,
  "hiddenAt" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "UQ_message_hidden_message_user" UNIQUE ("messageId", "userId")
);

-- "Clear chat": per user, hide everything created up to "clearedAt".
CREATE TABLE IF NOT EXISTS conversation_clears (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "conversationId" uuid NOT NULL REFERENCES conversations("id") ON DELETE CASCADE,
  "userId" uuid NOT NULL REFERENCES users("id") ON DELETE CASCADE,
  "clearedAt" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "UQ_conversation_clears_conversation_user" UNIQUE ("conversationId", "userId")
);
