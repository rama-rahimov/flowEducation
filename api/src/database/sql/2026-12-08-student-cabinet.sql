-- Student Cabinet: class materials and the teacher schedule move from browser storage
-- to the database; lesson attempts (answers, progress, results), assignments with
-- review, the student's dictionary, study days (streak), profile photo and settings.
-- In development TypeORM applies this automatically (synchronize). Run it once in
-- production, where synchronize is off. It only adds tables, columns and indexes;
-- existing rows keep their data. Safe to run more than once.
-- Constraint names match the ones TypeORM generates, so synchronize leaves them alone.

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------- users
ALTER TABLE users ADD COLUMN IF NOT EXISTS "avatarUrl" text NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "preferences" jsonb NOT NULL DEFAULT '{}'::jsonb;

-- ---------------------------------------------------------------- class materials
CREATE TABLE IF NOT EXISTS class_materials (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  "groupId" uuid NOT NULL,
  "materialId" uuid NULL,
  "boardId" uuid NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "PK_d6edfd6a08a4402a7ae8a931df0" PRIMARY KEY (id),
  CONSTRAINT "FK_a79bef58e54101b57fbbed02d76" FOREIGN KEY ("groupId") REFERENCES groups(id) ON DELETE CASCADE,
  CONSTRAINT "FK_c8b215d5d40e09bd7c71231f584" FOREIGN KEY ("materialId") REFERENCES materials(id) ON DELETE CASCADE,
  CONSTRAINT "FK_457be18bbd07e12275a1a90dd32" FOREIGN KEY ("boardId") REFERENCES whiteboards(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_class_materials_material" ON class_materials ("groupId", "materialId") WHERE ("materialId" IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_class_materials_board" ON class_materials ("groupId", "boardId") WHERE ("boardId" IS NOT NULL);

-- ---------------------------------------------------------------- teacher schedule
CREATE TABLE IF NOT EXISTS teacher_schedules (
  "userId" uuid NOT NULL,
  "timeZone" varchar(120) DEFAULT 'Europe/Moscow' NOT NULL,
  data jsonb DEFAULT '{}'::jsonb NOT NULL,
  settings jsonb DEFAULT '{}'::jsonb NOT NULL,
  "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "PK_427f1d6cd470d2f080cf7e2c83f" PRIMARY KEY ("userId"),
  CONSTRAINT "FK_427f1d6cd470d2f080cf7e2c83f" FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------- assignments
CREATE TABLE IF NOT EXISTS assignments (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  "teacherId" uuid NOT NULL,
  "groupId" uuid NOT NULL,
  "materialId" uuid NOT NULL,
  title varchar(200) NOT NULL,
  instructions text NULL,
  "dueAt" timestamp with time zone NULL,
  "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "PK_c54ca359535e0012b04dcbd80ee" PRIMARY KEY (id),
  CONSTRAINT "FK_e9a3111140d313859c9dfa8f22d" FOREIGN KEY ("teacherId") REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT "FK_4ec1ddf51a9de277fdeb7f7bc40" FOREIGN KEY ("groupId") REFERENCES groups(id) ON DELETE CASCADE,
  CONSTRAINT "FK_4473d89f74a5be18c50cfc701c4" FOREIGN KEY ("materialId") REFERENCES materials(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "IDX_assignments_group" ON assignments ("groupId");

-- ---------------------------------------------------------------- lesson attempts
CREATE TABLE IF NOT EXISTS lesson_attempts (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  "studentId" uuid NOT NULL,
  "materialId" uuid NOT NULL,
  "assignmentId" uuid NULL,
  status varchar(16) DEFAULT 'in_progress' NOT NULL,
  answers jsonb DEFAULT '{}'::jsonb NOT NULL,
  visited jsonb DEFAULT '[]'::jsonb NOT NULL,
  "currentSection" integer DEFAULT 0 NOT NULL,
  progress integer DEFAULT 0 NOT NULL,
  correct integer DEFAULT 0 NOT NULL,
  total integer DEFAULT 0 NOT NULL,
  "scorePercent" integer NULL,
  grade varchar(40) NULL,
  feedback text NULL,
  "reviewedById" uuid NULL,
  "reviewedAt" timestamp with time zone NULL,
  "completedAt" timestamp with time zone NULL,
  "startedAt" timestamp with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "PK_f77f6a55976c55b6639d7136578" PRIMARY KEY (id),
  CONSTRAINT "FK_e793785d2d4c524f9962835d287" FOREIGN KEY ("studentId") REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT "FK_b1bc681da3968dc359362fdbc35" FOREIGN KEY ("materialId") REFERENCES materials(id) ON DELETE CASCADE,
  CONSTRAINT "FK_017e82782fd79878c6ce66dd341" FOREIGN KEY ("assignmentId") REFERENCES assignments(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_lesson_attempts_lesson" ON lesson_attempts ("studentId", "materialId") WHERE ("assignmentId" IS NULL);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_lesson_attempts_assignment" ON lesson_attempts ("studentId", "assignmentId") WHERE ("assignmentId" IS NOT NULL);

-- ---------------------------------------------------------------- dictionary
CREATE TABLE IF NOT EXISTS student_words (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  "studentId" uuid NOT NULL,
  word varchar(200) NOT NULL,
  "wordKey" varchar(200) NOT NULL,
  translation text NULL,
  meaning text NULL,
  pronunciation varchar(200) NULL,
  "imageUrl" text NULL,
  "materialId" uuid NULL,
  status varchar(16) DEFAULT 'learning' NOT NULL,
  stage integer DEFAULT 0 NOT NULL,
  "correctCount" integer DEFAULT 0 NOT NULL,
  "wrongCount" integer DEFAULT 0 NOT NULL,
  "lastReviewedAt" timestamp with time zone NULL,
  "nextReviewAt" timestamp with time zone NULL,
  "learnedAt" timestamp with time zone NULL,
  "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "PK_c6a514ccd91b4715d85b0e1dce2" PRIMARY KEY (id),
  CONSTRAINT "FK_1a0f65287324046a3c4c9c67ff0" FOREIGN KEY ("studentId") REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT "FK_12a851a991362d215654ee7bc7c" FOREIGN KEY ("materialId") REFERENCES materials(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_student_words_key" ON student_words ("studentId", "wordKey");

-- ---------------------------------------------------------------- study days (streak)
CREATE TABLE IF NOT EXISTS student_activity_days (
  "userId" uuid NOT NULL,
  day date NOT NULL,
  actions integer DEFAULT 0 NOT NULL,
  CONSTRAINT "PK_34831f085c247c3c594e499091b" PRIMARY KEY ("userId", day),
  CONSTRAINT "FK_e7cc761ef32002a21847ec81ed6" FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE
);

COMMIT;
