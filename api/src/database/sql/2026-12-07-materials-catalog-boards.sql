-- Materials, the shared catalog and boards move from browser storage to the database.
-- In development TypeORM applies this automatically (synchronize). Run it once in
-- production, where synchronize is off. It only adds columns, constraints and indexes;
-- existing rows keep their data. Safe to run more than once.

BEGIN;

-- ---------------------------------------------------------------- materials
ALTER TYPE materials_kind_enum ADD VALUE IF NOT EXISTS 'lesson';
COMMIT;
BEGIN;

ALTER TABLE materials ALTER COLUMN "teacherId" DROP NOT NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "ownerId" uuid NULL
  REFERENCES users("id") ON DELETE CASCADE;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "scope" varchar(16) NOT NULL DEFAULT 'personal';
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "status" varchar(16) NOT NULL DEFAULT 'draft';
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "titleKey" varchar(255) NOT NULL DEFAULT '';
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "publishedTitleKey" varchar(255) NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "description" text NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "coverUrl" text NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "level" varchar(20) NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "price" varchar(40) NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "content" jsonb NOT NULL DEFAULT '{}';
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "publishedContent" jsonb NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "unpublishedChanges" boolean NOT NULL DEFAULT false;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "sourceId" uuid NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "legacyId" varchar(200) NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "publishedAt" timestamp NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS "updatedAt" timestamp NOT NULL DEFAULT now();

-- Older rows: owner = the user of the teacher profile; title key from the title.
UPDATE materials m SET "ownerId" = tp."userId"
  FROM teacher_profiles tp
  WHERE m."ownerId" IS NULL AND m."teacherId" = tp.id;
UPDATE materials SET "titleKey" = lower(regexp_replace(btrim(title), '\s+', ' ', 'g'))
  WHERE "titleKey" = '';

-- If older rows already break the per-teacher rule, number the later duplicates
-- instead of failing (nothing is deleted).
WITH dups AS (
  SELECT id, row_number() OVER (PARTITION BY "ownerId", "titleKey" ORDER BY "createdAt", id) AS n
  FROM materials WHERE "scope" = 'personal' AND "ownerId" IS NOT NULL
)
UPDATE materials m SET title = m.title || ' (' || d.n || ')',
                       "titleKey" = m."titleKey" || ' (' || d.n || ')'
  FROM dups d WHERE m.id = d.id AND d.n > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_materials_personal_owner_title"
  ON materials ("ownerId", "titleKey") WHERE "scope" = 'personal';
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_materials_catalog_published_title"
  ON materials ("publishedTitleKey") WHERE "scope" = 'catalog' AND "status" = 'published';
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_materials_owner_legacy"
  ON materials ("ownerId", "legacyId") WHERE "legacyId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "IDX_materials_scope_status" ON materials ("scope", "status");

-- ---------------------------------------------------------------- boards
ALTER TABLE whiteboards ALTER COLUMN "teacherId" DROP NOT NULL;
ALTER TABLE whiteboards ADD COLUMN IF NOT EXISTS "ownerId" uuid NULL
  REFERENCES users("id") ON DELETE CASCADE;
ALTER TABLE whiteboards ADD COLUMN IF NOT EXISTS "titleKey" varchar(255) NOT NULL DEFAULT '';
ALTER TABLE whiteboards ADD COLUMN IF NOT EXISTS "coverUrl" text NULL;
ALTER TABLE whiteboards ADD COLUMN IF NOT EXISTS "legacyId" varchar(200) NULL;

UPDATE whiteboards w SET "ownerId" = tp."userId"
  FROM teacher_profiles tp
  WHERE w."ownerId" IS NULL AND w."teacherId" = tp.id;
UPDATE whiteboards SET "titleKey" = lower(regexp_replace(btrim(title), '\s+', ' ', 'g'))
  WHERE "titleKey" = '';

WITH dups AS (
  SELECT id, row_number() OVER (PARTITION BY "ownerId", "titleKey" ORDER BY "createdAt", id) AS n
  FROM whiteboards WHERE "ownerId" IS NOT NULL
)
UPDATE whiteboards w SET title = w.title || ' (' || d.n || ')',
                         "titleKey" = w."titleKey" || ' (' || d.n || ')'
  FROM dups d WHERE w.id = d.id AND d.n > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_whiteboards_owner_title" ON whiteboards ("ownerId", "titleKey");
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_whiteboards_owner_legacy"
  ON whiteboards ("ownerId", "legacyId") WHERE "legacyId" IS NOT NULL;

COMMIT;
