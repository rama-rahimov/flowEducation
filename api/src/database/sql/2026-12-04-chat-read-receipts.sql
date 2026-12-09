-- Chat read receipts. In development TypeORM creates the table automatically
-- (synchronize). Run this once in production, where synchronize is off.
-- Existing messages simply have no reads yet, so they show as "sent".

CREATE TABLE IF NOT EXISTS message_reads (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "messageId" uuid NOT NULL REFERENCES messages("id") ON DELETE CASCADE,
  "userId" uuid NOT NULL REFERENCES users("id") ON DELETE CASCADE,
  "readAt" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "UQ_message_reads_message_user" UNIQUE ("messageId", "userId")
);
CREATE INDEX IF NOT EXISTS "IDX_message_reads_user" ON message_reads ("userId");
