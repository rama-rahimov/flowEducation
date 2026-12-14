import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Student activation and refresh-token sessions:
 * - users: status (pending_activation | active | blocked), activatedAt,
 *   firstLoginAt, lastLoginAt; passwordHash may be empty until activation;
 * - activation_tokens: one-time activation links (only hashes);
 * - user_sessions: refresh-token families (only hashes).
 *
 * Written with IF NOT EXISTS so it also runs on a local database whose schema
 * was already created by `synchronize`.
 */
export class AccountActivationAndSessions1797300000000 implements MigrationInterface {
  name = 'AccountActivationAndSessions1797300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "status" character varying(32) NOT NULL DEFAULT 'active'`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "activatedAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "firstLoginAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "passwordHash" DROP NOT NULL`);
    // Existing accounts already had a password: they count as activated when created.
    await queryRunner.query(
      `UPDATE "users" SET "activatedAt" = "createdAt" WHERE "status" = 'active' AND "activatedAt" IS NULL`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "activation_tokens" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "tokenHash" character varying(64) NOT NULL,
      "expiresAt" TIMESTAMP NOT NULL,
      "usedAt" TIMESTAMP,
      "revokedAt" TIMESTAMP,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "userId" uuid NOT NULL,
      CONSTRAINT "UQ_activation_tokens_tokenHash" UNIQUE ("tokenHash"),
      CONSTRAINT "PK_activation_tokens" PRIMARY KEY ("id"),
      CONSTRAINT "FK_activation_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_activation_tokens_userId" ON "activation_tokens" ("userId")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "user_sessions" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "tokenHash" character varying(64) NOT NULL,
      "previousTokenHash" character varying(64),
      "rotatedAt" TIMESTAMP,
      "expiresAt" TIMESTAMP NOT NULL,
      "revokedAt" TIMESTAMP,
      "revokedReason" character varying(32),
      "userAgent" character varying(255),
      "ip" character varying(64),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "lastUsedAt" TIMESTAMP NOT NULL DEFAULT now(),
      "userId" uuid NOT NULL,
      CONSTRAINT "PK_user_sessions" PRIMARY KEY ("id"),
      CONSTRAINT "FK_user_sessions_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_sessions_userId" ON "user_sessions" ("userId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "activation_tokens"`);
    // Pending accounts have no password and cannot go back to the old schema.
    await queryRunner.query(`DELETE FROM "users" WHERE "passwordHash" IS NULL`);
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "passwordHash" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "lastLoginAt"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "firstLoginAt"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "activatedAt"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "status"`);
  }
}
