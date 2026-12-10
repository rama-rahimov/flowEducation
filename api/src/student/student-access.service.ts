import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { dateKeyIn, validTimeZone } from './schedule-utils.js';

export interface GroupRow {
  id: string;
  name: string;
  lessonType: string;
  image: string | null;
  teacherUserId: string;
  teacherName: string;
  teacherEmail: string;
  teacherAvatar: string | null;
  createdAt: Date;
}

/** Display name the same way the rest of the app builds it. */
export function personName(row: {
  displayName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}) {
  const full = [row.firstName, row.lastName].filter(Boolean).join(' ').trim();
  return row.displayName?.trim() || full || String(row.email ?? '').split('@')[0] || 'User';
}

const GROUP_SELECT = `
  SELECT g.id, g.name, g."lessonType", g.image, g."createdAt",
         tu.id AS "teacherUserId", tu."displayName", tu."firstName", tu."lastName",
         tu.email AS "teacherEmail", tu."avatarUrl" AS "teacherAvatar"
  FROM groups g
  JOIN teacher_profiles tp ON tp.id = g."teacherId"
  JOIN users tu ON tu.id = tp."userId"`;

/**
 * Who may see what. Students reach data only through the classes they are a
 * member of; teachers only through the classes they own.
 */
@Injectable()
export class StudentAccessService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.query(sql, params);
  }

  private mapGroup(row: Record<string, unknown>): GroupRow {
    return {
      id: String(row.id),
      name: String(row.name),
      lessonType: String(row.lessonType),
      image: (row.image as string) ?? null,
      createdAt: row.createdAt as Date,
      teacherUserId: String(row.teacherUserId),
      teacherName: personName({
        displayName: row.displayName as string,
        firstName: row.firstName as string,
        lastName: row.lastName as string,
        email: row.teacherEmail as string,
      }),
      teacherEmail: String(row.teacherEmail ?? ''),
      teacherAvatar: (row.teacherAvatar as string) ?? null,
    };
  }

  async studentGroups(userId: string): Promise<GroupRow[]> {
    const rows = await this.query(
      `${GROUP_SELECT}
       JOIN group_members gm ON gm."groupId" = g.id
       JOIN student_profiles sp ON sp.id = gm."studentId"
       WHERE sp."userId" = $1
       ORDER BY gm."joinedAt" ASC`,
      [userId],
    );
    return rows.map((row) => this.mapGroup(row));
  }

  async studentGroupIds(userId: string) {
    return (await this.studentGroups(userId)).map((group) => group.id);
  }

  async studentGroup(userId: string, groupId: string) {
    const group = (await this.studentGroups(userId)).find((item) => item.id === groupId);
    if (!group) throw new NotFoundException('Class not found');
    return group;
  }

  async teacherGroup(teacherUserId: string, groupId: string) {
    const rows = await this.query(`${GROUP_SELECT} WHERE g.id = $1 AND tu.id = $2`, [groupId, teacherUserId]);
    if (!rows.length) throw new NotFoundException('Class not found');
    return this.mapGroup(rows[0]);
  }

  async teacherGroups(teacherUserId: string) {
    const rows = await this.query(`${GROUP_SELECT} WHERE tu.id = $1 ORDER BY g."createdAt" ASC`, [teacherUserId]);
    return rows.map((row) => this.mapGroup(row));
  }

  async groupMembers(groupId: string) {
    const rows = await this.query<Record<string, string | null>>(
      `SELECT u.id, u."displayName", u."firstName", u."lastName", u.email, u."avatarUrl"
       FROM group_members gm
       JOIN student_profiles sp ON sp.id = gm."studentId"
       JOIN users u ON u.id = sp."userId"
       WHERE gm."groupId" = $1
       ORDER BY gm."joinedAt" ASC`,
      [groupId],
    );
    return rows.map((row) => ({ id: String(row.id), name: personName(row), avatarUrl: row.avatarUrl ?? null }));
  }

  /** Materials a student can open: attached to one of their classes, or given as an assignment. */
  async assertStudentMaterial(userId: string, materialId: string) {
    const groupIds = await this.studentGroupIds(userId);
    if (!groupIds.length) throw new NotFoundException('Material not found');
    const rows = await this.query(
      `SELECT 1 FROM class_materials WHERE "materialId" = $1 AND "groupId" = ANY($2::uuid[])
       UNION ALL
       SELECT 1 FROM assignments WHERE "materialId" = $1 AND "groupId" = ANY($2::uuid[])
       LIMIT 1`,
      [materialId, groupIds],
    );
    if (!rows.length) throw new NotFoundException('Material not found');
  }

  async userTimeZone(userId: string) {
    const rows = await this.query<{ timezone: string | null; role: number }>(
      'SELECT timezone, role FROM users WHERE id = $1',
      [userId],
    );
    const fallback = Number(rows[0]?.role) === 2 ? 'Europe/Moscow' : 'Asia/Baku';
    return validTimeZone(rows[0]?.timezone, fallback);
  }

  /** Marks today (in the student's time zone) as a study day. */
  async recordActivity(userId: string, actions = 1) {
    const day = dateKeyIn(new Date(), await this.userTimeZone(userId));
    await this.query(
      `INSERT INTO student_activity_days ("userId", day, actions) VALUES ($1, $2, $3)
       ON CONFLICT ("userId", day) DO UPDATE SET actions = student_activity_days.actions + EXCLUDED.actions`,
      [userId, day, actions],
    );
  }

  assertRole(actual: number, expected: number) {
    if (actual !== expected) throw new ForbiddenException('Insufficient permissions');
  }
}
