-- Homework in Material Builder (2026-12-08).
-- Safe to run more than once. Run only after a database backup.
-- Dev databases with TypeORM synchronize create these automatically.

BEGIN;

-- Assignment = one Homework section given to a class (or chosen students), with a frozen copy.
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "sectionId" varchar(120);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "sectionTitle" varchar(300);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "content" jsonb;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "materialVersion" timestamptz;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "audience" varchar(16) NOT NULL DEFAULT 'class';
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "settings" jsonb NOT NULL DEFAULT '{}';

-- Attempt = one try of a student; answers, timing and the teacher's assessment.
ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS "attemptNumber" integer NOT NULL DEFAULT 1;
ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS "activeSeconds" integer NOT NULL DEFAULT 0;
ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS "lastActivityAt" timestamptz;
ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS "answerTimes" jsonb NOT NULL DEFAULT '{}';
ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS "manualReviews" jsonb NOT NULL DEFAULT '{}';
ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS "finalScore" integer;

-- Several attempts per assignment: unique per attempt number instead of one per student.
DROP INDEX IF EXISTS "UQ_lesson_attempts_assignment";
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_lesson_attempts_assignment_try"
  ON lesson_attempts ("studentId", "assignmentId", "attemptNumber")
  WHERE "assignmentId" IS NOT NULL;

-- Recipient = a chosen student of an assignment given to "chosen students".
CREATE TABLE IF NOT EXISTS assignment_recipients (
  "assignmentId" uuid NOT NULL,
  "studentId" uuid NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "PK_assignment_recipients" PRIMARY KEY ("assignmentId", "studentId"),
  CONSTRAINT "FK_assignment_recipients_assignment" FOREIGN KEY ("assignmentId") REFERENCES assignments(id) ON DELETE CASCADE,
  CONSTRAINT "FK_assignment_recipients_student" FOREIGN KEY ("studentId") REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "IDX_assignment_recipients_student" ON assignment_recipients ("studentId");

COMMIT;
