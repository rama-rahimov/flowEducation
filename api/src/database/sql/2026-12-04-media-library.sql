-- Media Library tables. In development TypeORM creates them automatically
-- (synchronize). Run this once in production, where synchronize is off.

CREATE TABLE IF NOT EXISTS media_assets (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "ownerId" uuid NOT NULL REFERENCES users("id") ON DELETE CASCADE,
  "type" varchar(10) NOT NULL,
  "source" varchar(16) NOT NULL,
  "title" varchar(200) NOT NULL DEFAULT '',
  "mimeType" varchar(100),
  "sizeBytes" bigint,
  "width" integer,
  "height" integer,
  "storageKey" varchar(300),
  "checksum" varchar(64),
  "youtubeId" varchar(20),
  "sourceUrl" text,
  "provider" varchar(40),
  "externalId" varchar(120),
  "author" varchar(200),
  "authorUrl" text,
  "license" varchar(120),
  "licenseUrl" text,
  "attribution" text,
  "prompt" text,
  "inLibrary" boolean NOT NULL DEFAULT false,
  "orphanedSince" timestamptz,
  "deletedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "IDX_media_assets_owner_type_library" ON media_assets ("ownerId", "type", "inLibrary");
CREATE INDEX IF NOT EXISTS "IDX_media_assets_owner_checksum" ON media_assets ("ownerId", "checksum");

CREATE TABLE IF NOT EXISTS media_usages (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "assetId" uuid NOT NULL REFERENCES media_assets("id") ON DELETE CASCADE,
  "ownerId" uuid NOT NULL,
  "materialId" varchar(200) NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "UQ_media_usages_asset_material" UNIQUE ("assetId", "materialId")
);
CREATE INDEX IF NOT EXISTS "IDX_media_usages_owner_material" ON media_usages ("ownerId", "materialId");
