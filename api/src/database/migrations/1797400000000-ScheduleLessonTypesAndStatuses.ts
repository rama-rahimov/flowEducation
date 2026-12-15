import { MigrationInterface, QueryRunner } from 'typeorm';

type Json = Record<string, unknown>;

const STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show', 'teacher_absent'];

function upStatus(value: unknown) {
  const raw = String(value ?? '').toLowerCase();
  if (STATUSES.includes(raw)) return raw;
  if (raw === 'canceled' || raw.startsWith('canceled_') || raw.startsWith('cancelled_')) return 'cancelled';
  if (raw === 'no_show_student') return 'no_show';
  if (raw === 'no_show_teacher') return 'teacher_absent';
  return 'scheduled';
}

function downStatus(value: unknown) {
  const raw = String(value ?? '');
  if (raw === 'completed') return 'completed';
  if (raw === 'cancelled' || raw === 'no_show' || raw === 'teacher_absent') return 'canceled';
  return 'scheduled';
}

function list(value: unknown) {
  return Array.isArray(value) ? (value as Json[]) : [];
}

function map(data: Json, status: (value: unknown) => string, withType: boolean): Json {
  const overrides = data.overrides && typeof data.overrides === 'object' && !Array.isArray(data.overrides)
    ? (data.overrides as Record<string, Json>)
    : {};
  const result: Json = {
    ...data,
    lessons: list(data.lessons).map((lesson) => {
      const next: Json = { ...lesson, status: status(lesson?.status) };
      if (withType) next.type = 'one_time';
      else delete next.type;
      return next;
    }),
    series: list(data.series).map((series) => {
      const next: Json = { ...series, status: status(series?.status) };
      if (withType) next.type = 'regular';
      else delete next.type;
      return next;
    }),
    overrides: Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [
        key,
        value && typeof value === 'object' && value.status !== undefined ? { ...value, status: status(value.status) } : value,
      ]),
    ),
  };
  return result;
}

/**
 * Teacher schedules (`teacher_schedules.data`, jsonb) get an explicit scheduling
 * type and the new lesson statuses:
 * - every one-time lesson gets `type: 'one_time'`, every weekly series `type: 'regular'`;
 * - statuses become scheduled | completed | cancelled | no_show | teacher_absent
 *   (old "canceled" → "cancelled"), on lessons, series and per-day overrides.
 * Nothing else in the data changes; no table columns change, so it runs the
 * same on a database created by `synchronize`.
 */
export class ScheduleLessonTypesAndStatuses1797400000000 implements MigrationInterface {
  name = 'ScheduleLessonTypesAndStatuses1797400000000';

  private async convert(queryRunner: QueryRunner, status: (value: unknown) => string, withType: boolean) {
    const rows: Array<{ userId: string; data: Json | null }> = await queryRunner.query(
      `SELECT "userId", "data" FROM "teacher_schedules"`,
    );
    for (const row of rows) {
      if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) continue;
      const next = map(row.data, status, withType);
      if (JSON.stringify(next) === JSON.stringify(row.data)) continue;
      await queryRunner.query(`UPDATE "teacher_schedules" SET "data" = $1::jsonb WHERE "userId" = $2`, [
        JSON.stringify(next),
        row.userId,
      ]);
    }
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.convert(queryRunner, upStatus, true);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.convert(queryRunner, downStatus, false);
  }
}
