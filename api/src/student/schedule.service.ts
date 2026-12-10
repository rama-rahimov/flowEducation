import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TeacherSchedule } from '../database/entities/student.entity.js';
import { expandSchedule, Occurrence, validTimeZone, weeklyPattern } from './schedule-utils.js';
import { StudentAccessService } from './student-access.service.js';

const MAX_SCHEDULE_BYTES = 2 * 1024 * 1024;

@Injectable()
export class ScheduleService {
  constructor(
    @InjectRepository(TeacherSchedule) private readonly schedules: Repository<TeacherSchedule>,
    private readonly access: StudentAccessService,
  ) {}

  /** The teacher's own schedule; `data` is null until it was saved once. */
  async getOwn(userId: string) {
    const row = await this.schedules.findOne({ where: { userId } });
    return {
      data: row ? row.data : null,
      settings: row?.settings ?? null,
      timeZone: row?.timeZone ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  async saveOwn(userId: string, input: { data?: unknown; settings?: unknown; timeZone?: string }) {
    const row = (await this.schedules.findOne({ where: { userId } })) ??
      this.schedules.create({ userId, data: {}, settings: {} });
    if (input.data !== undefined) {
      if (!input.data || typeof input.data !== 'object' || Array.isArray(input.data)) {
        throw new BadRequestException('Schedule must be an object');
      }
      if (JSON.stringify(input.data).length > MAX_SCHEDULE_BYTES) {
        throw new BadRequestException('Schedule is too large');
      }
      const data = input.data as Record<string, unknown>;
      row.data = {
        lessons: Array.isArray(data.lessons) ? data.lessons : [],
        series: Array.isArray(data.series) ? data.series : [],
        overrides: data.overrides && typeof data.overrides === 'object' ? data.overrides : {},
      };
    }
    if (input.settings !== undefined && input.settings && typeof input.settings === 'object') {
      const settings = input.settings as Record<string, unknown>;
      row.settings = { start: String(settings.start ?? ''), end: String(settings.end ?? '') };
    }
    if (input.timeZone) row.timeZone = validTimeZone(input.timeZone, row.timeZone ?? 'Europe/Moscow');
    const saved = await this.schedules.save(row);
    return { saved: true, updatedAt: saved.updatedAt };
  }

  /** Lessons of the student's classes between now and `days` days ahead. */
  async upcomingForStudent(userId: string, days = 14, onlyGroupId?: string) {
    const groups = await this.access.studentGroups(userId);
    const visible = onlyGroupId ? groups.filter((group) => group.id === onlyGroupId) : groups;
    if (!visible.length) return [];
    const groupById = new Map(visible.map((group) => [group.id, group]));
    const teacherIds = [...new Set(visible.map((group) => group.teacherUserId))];
    const rows = await this.schedules.find({ where: { userId: In(teacherIds) } });
    const now = new Date();
    // Lessons that already started but have not ended yet are still shown.
    const from = new Date(now.getTime() - 3 * 60 * 60000);
    const to = new Date(now.getTime() + days * 24 * 60 * 60000);
    const result: Array<Occurrence & { className: string; teacherName: string; live: boolean }> = [];

    for (const row of rows) {
      const classIds = new Set(visible.filter((group) => group.teacherUserId === row.userId).map((group) => group.id));
      for (const item of expandSchedule(row.data, validTimeZone(row.timeZone, 'Europe/Moscow'), from, to, classIds)) {
        if (new Date(item.endsAt) < now) continue;
        const group = groupById.get(item.classId)!;
        result.push({
          ...item,
          className: group.name,
          teacherName: group.teacherName,
          live: new Date(item.startsAt) <= now && new Date(item.endsAt) >= now,
        });
      }
    }
    return result.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }

  /** Weekly pattern of one class, each item with its next start (for local-time display). */
  async classPattern(teacherUserId: string, groupId: string) {
    const row = await this.schedules.findOne({ where: { userId: teacherUserId } });
    if (!row) return [];
    const timeZone = validTimeZone(row.timeZone, 'Europe/Moscow');
    const pattern = weeklyPattern(row.data, groupId);
    const now = new Date();
    const upcoming = expandSchedule(row.data, timeZone, now, new Date(now.getTime() + 8 * 86400000), new Set([groupId]))
      .filter((item) => item.regular);
    return pattern.map((item) => ({
      ...item,
      nextStartsAt: upcoming.find((occ) => occ.weekday === item.weekday && occ.time === item.time)?.startsAt ?? null,
    }));
  }
}
