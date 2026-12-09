-- Chat replies: a message can quote the message it answers.
-- The constraint name matches the one TypeORM generates for Message.replyTo.
-- In development TypeORM applies this automatically (synchronize). Run it once
-- in production, where synchronize is off. Existing messages are unaffected.

ALTER TABLE messages ADD COLUMN IF NOT EXISTS "replyToId" uuid NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'messages'::regclass AND contype = 'f'
      AND conname = 'FK_f550135b17eaf7c5452ae5fd4a8'
  ) THEN
    ALTER TABLE messages
      ADD CONSTRAINT "FK_f550135b17eaf7c5452ae5fd4a8"
      FOREIGN KEY ("replyToId") REFERENCES messages("id") ON DELETE SET NULL;
  END IF;
END $$;
