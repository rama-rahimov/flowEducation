import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { EntityManager, In, Repository } from 'typeorm';
import { TeacherSchedule } from '../database/entities/student.entity.js';
import {
  LessonStatus,
  Occurrence,
  dateKeyIn,
  expandSchedule,
  normalizeStatus,
  parseSeriesKey,
  seriesActiveOn,
  validTimeZone,
  weekdayIndexOf,
  weeklyPattern,
  zonedTimeToUtc,
} from './schedule-utils.js';
import { StudentAccessService, personName } from './student-access.service.js';

const MAX_SCHEDULE_BYTES = 2 * 1024 * 1024;
/** How far ahead weekly lessons are checked for conflicts. */
const CONFLICT_HORIZON_DAYS = 26 * 7;
const DAY_MS = 86400000;
/** Statuses a lesson may get only once it has started. */
const AFTER_START: LessonStatus[] = ['completed', 'no_show', 'teacher_absent'];

type Json = Record<string, unknown>;
export interface ScheduleData {
  lessons: Json[];
  series: Json[];
  overrides: Record<string, Json>;
}

export interface CreateLessonInput {
  classId: string;
  type: 'one_time' | 'regular';
  date: string;
  time: string;
  durationMin: number;
  timeZone?: string;
}

export interface RescheduleInput {
  key: string;
  date: string;
  time: string;
  durationMin?: number;
  scope?: 'single' | 'following';
  timeZone?: string;
}

/** One lesson of the schedule found by its key, with where its data lives. */
interface Located {
  occurrence: Occurrence;
  lesson?: Json;
  series?: Json;
  overrideKey?: string;
}

function cleanData(raw: unknown): ScheduleData {
  const data = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Json;
  return {
    lessons: Array.isArray(data.lessons) ? (data.lessons as Json[]) : [],
    series: Array.isArray(data.series) ? (data.series as Json[]) : [],
    overrides:
      data.overrides && typeof data.overrides === 'object' && !Array.isArray(data.overrides)
        ? (data.overrides as Record<string, Json>)
        : {},
  };
}

/** Old values (status "canceled", no `type`) brought to the current shape. */
function normalizeData(raw: unknown): ScheduleData {
  const data = cleanData(raw);
  return {
    lessons: data.lessons
      .filter((lesson) => lesson && typeof lesson === 'object')
      .map((lesson) => ({ ...lesson, type: 'one_time', status: normalizeStatus(lesson.status) })),
    series: data.series
      .filter((series) => series && typeof series === 'object')
      .map((series) => ({ ...series, type: 'regular', status: normalizeStatus(series.status) })),
    overrides: Object.fromEntries(
      Object.entries(data.overrides).map(([key, value]) => [
        key,
        value?.status ? { ...value, status: normalizeStatus(value.status) } : value,
      ]),
    ),
  };
}

/** "2026-12-20 18:00–19:00 (Europe/Moscow)" */
function slotLabel(item: Occurrence, zone: string) {
  const time = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
  return `${dateKeyIn(new Date(item.startsAt), zone)} ${time(item.startsAt)}–${time(item.endsAt)} (${zone})`;
}

function overlaps(a: Occurrence, b: Occurrence) {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

function checkSlot(date: unknown, time: unknown) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Invalid date');
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new BadRequestException('Invalid time');
}

function checkDuration(value: unknown) {
  const duration = Number(value);
  if (!Number.isInteger(duration) || duration < 5 || duration > 600) {
    throw new BadRequestException('Duration must be between 5 and 600 minutes');
  }
  return duration;
}

function assertFuture(startsAt: Date, now: Date) {
  if (startsAt.getTime() <= now.getTime()) {
    throw new BadRequestException('Lessons cannot be scheduled in the past. Choose a later date and time.');
  }
}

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
      data: row ? normalizeData(row.data) : null,
      settings: row?.settings ?? null,
      timeZone: row?.timeZone ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  /**
   * Working hours and time zone. Lessons are changed only by the routes below,
   * which check them; `data` is taken only once, to import a schedule that was
   * kept in the browser before it moved to the server.
   */
  async saveOwn(userId: string, input: { data?: unknown; settings?: unknown; timeZone?: string }) {
    const row = (await this.schedules.findOne({ where: { userId } })) ??
      this.schedules.create({ userId, data: {}, settings: {} });
    if (input.data !== undefined) {
      const existing = cleanData(row.data);
      const isEmpty = !existing.lessons.length && !existing.series.length && !Object.keys(existing.overrides).length;
      if (!isEmpty) {
        throw new BadRequestException('Lessons are changed one by one. Reload the page to get the current schedule.');
      }
      if (!input.data || typeof input.data !== 'object' || Array.isArray(input.data)) {
        throw new BadRequestException('Schedule must be an object');
      }
      if (JSON.stringify(input.data).length > MAX_SCHEDULE_BYTES) {
        throw new BadRequestException('Schedule is too large');
      }
      // Only lessons of the teacher's own classes are imported.
      const own = new Set((await this.access.teacherGroups(userId)).map((group) => group.id));
      const data = normalizeData(input.data);
      const lessons = data.lessons.filter((lesson) => own.has(String(lesson.classId ?? '')));
      const series = data.series.filter((item) => own.has(String(item.classId ?? '')));
      const seriesIds = new Set(series.map((item) => String(item.id)));
      const overrides = Object.fromEntries(
        Object.entries(data.overrides).filter(([key]) => seriesIds.has(key.split('|')[0])),
      );
      row.data = { lessons, series, overrides };
    }
    if (input.settings !== undefined && input.settings && typeof input.settings === 'object') {
      const settings = input.settings as Record<string, unknown>;
      row.settings = { start: String(settings.start ?? ''), end: String(settings.end ?? '') };
    }
    if (input.timeZone) row.timeZone = validTimeZone(input.timeZone, row.timeZone ?? 'Europe/Moscow');
    const saved = await this.schedules.save(row);
    return { saved: true, updatedAt: saved.updatedAt, data: normalizeData(saved.data) };
  }

  /** Runs a change on the teacher's schedule row, locked against parallel changes. */
  private async change<T>(
    userId: string,
    timeZone: string | undefined,
    work: (data: ScheduleData, zone: string, manager: EntityManager) => Promise<T>,
  ) {
    return this.schedules.manager.transaction(async (manager) => {
      const repo = manager.getRepository(TeacherSchedule);
      await manager.query(
        `INSERT INTO teacher_schedules ("userId") VALUES ($1) ON CONFLICT ("userId") DO NOTHING`,
        [userId],
      );
      const row = await repo.findOne({ where: { userId }, lock: { mode: 'pessimistic_write' } });
      if (!row) throw new NotFoundException('Schedule not found');
      if (timeZone) row.timeZone = validTimeZone(timeZone, row.timeZone ?? 'Europe/Moscow');
      const zone = validTimeZone(row.timeZone, 'Europe/Moscow');
      const data = normalizeData(row.data);
      const result = await work(data, zone, manager);
      if (JSON.stringify(data).length > MAX_SCHEDULE_BYTES) throw new BadRequestException('Schedule is too large');
      row.data = data as unknown as Record<string, unknown>;
      await repo.save(row);
      return { ...result, data };
    });
  }

  /** Finds a one-time lesson by id or a weekly lesson by "<seriesId>|<date>|<time>". */
  private locate(data: ScheduleData, key: string, zone: string): Located {
    const parsed = parseSeriesKey(key);
    if (!parsed) {
      const lesson = data.lessons.find((item) => String(item.id) === key);
      if (!lesson) throw new NotFoundException('Lesson not found');
      const start = new Date(String(lesson.startsAt));
      const duration = Number(lesson.durationMin) || 30;
      return {
        lesson,
        occurrence: {
          key,
          classId: String(lesson.classId ?? ''),
          className: String(lesson.className ?? ''),
          startsAt: start.toISOString(),
          endsAt: new Date(start.getTime() + duration * 60000).toISOString(),
          durationMin: duration,
          status: normalizeStatus(lesson.status),
          type: 'one_time',
          regular: false,
        },
      };
    }
    const series = data.series.find((item) => String(item.id) === parsed.seriesId);
    if (
      !series ||
      series.time !== parsed.time ||
      weekdayIndexOf(parsed.dateKey) !== series.weekday ||
      !seriesActiveOn(series, parsed.dateKey)
    ) {
      throw new NotFoundException('Lesson not found');
    }
    const override = data.overrides[key] ?? {};
    const start = override.movedTo
      ? new Date(String(override.movedTo))
      : zonedTimeToUtc(parsed.dateKey, parsed.time, zone);
    const duration = Number(override.durationMin) || Number(series.durationMin) || 30;
    return {
      series,
      overrideKey: key,
      occurrence: {
        key,
        classId: String(series.classId ?? ''),
        className: String(series.className ?? ''),
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + duration * 60000).toISOString(),
        durationMin: duration,
        status: normalizeStatus(override.status ?? series.status),
        type: 'regular',
        regular: true,
        seriesId: parsed.seriesId,
        originalDate: parsed.dateKey,
        moved: Boolean(override.movedTo),
      },
    };
  }

  /**
   * Rejects the change when one of the `isNew` lessons overlaps another lesson
   * of the teacher or of any student of `classId` (also with other teachers).
   * Cancelled lessons do not count. Weekly lessons are checked for half a year.
   */
  private async assertNoConflicts(
    teacherUserId: string,
    data: ScheduleData,
    zone: string,
    classId: string,
    isNew: (item: Occurrence) => boolean,
    until?: Date,
  ) {
    const now = new Date();
    const horizon = new Date(now.getTime() + CONFLICT_HORIZON_DAYS * DAY_MS);
    const to = until && until > horizon ? new Date(until.getTime() + DAY_MS) : horizon;
    const all = expandSchedule(data as unknown as Json, zone, now, to, null).filter(
      (item) => item.status !== 'cancelled',
    );
    const fresh = all.filter(isNew);
    if (!fresh.length) return;
    const others = all.filter((item) => !isNew(item));
    const describe = (item: Occurrence) => `${item.className || 'a lesson'} on ${slotLabel(item, zone)}`;

    for (const item of fresh) {
      const clash = others.find((other) => overlaps(item, other));
      if (clash) {
        throw new ConflictException(`Time conflict: you already have ${describe(clash)}.`);
      }
    }

    // Students of the class may also have lessons in other classes, with other teachers.
    const students = await this.access.query<Record<string, string | null>>(
      `SELECT u.id, u."displayName", u."firstName", u."lastName", u.email
       FROM group_members gm
       JOIN student_profiles sp ON sp.id = gm."studentId"
       JOIN users u ON u.id = sp."userId"
       WHERE gm."groupId" = $1`,
      [classId],
    );
    if (!students.length) return;
    const memberships = await this.access.query<{ studentUserId: string; groupId: string; teacherUserId: string }>(
      `SELECT sp."userId" AS "studentUserId", gm."groupId", tp."userId" AS "teacherUserId"
       FROM group_members gm
       JOIN student_profiles sp ON sp.id = gm."studentId"
       JOIN groups g ON g.id = gm."groupId"
       JOIN teacher_profiles tp ON tp.id = g."teacherId"
       WHERE sp."userId" = ANY($1::uuid[]) AND tp."userId" <> $2`,
      [students.map((student) => student.id), teacherUserId],
    );
    if (!memberships.length) return;
    const teacherIds = [...new Set(memberships.map((row) => row.teacherUserId))];
    const rows = await this.schedules.find({ where: { userId: In(teacherIds) } });
    for (const row of rows) {
      const groups = memberships.filter((item) => item.teacherUserId === row.userId);
      const tz = validTimeZone(row.timeZone, 'Europe/Moscow');
      const lessons = expandSchedule(row.data, tz, now, to, new Set(groups.map((item) => item.groupId))).filter(
        (item) => item.status !== 'cancelled',
      );
      for (const item of fresh) {
        const clash = lessons.find((other) => overlaps(item, other));
        if (!clash) continue;
        const studentId = groups.find((group) => group.groupId === clash.classId)?.studentUserId;
        const student = students.find((person) => person.id === studentId);
        throw new ConflictException(
          `Time conflict: ${student ? personName(student) : 'a student of this class'} already has another lesson on ${slotLabel(clash, zone)}.`,
        );
      }
    }
  }

  async createLesson(userId: string, input: CreateLessonInput) {
    checkSlot(input.date, input.time);
    const duration = checkDuration(input.durationMin);
    if (input.type !== 'one_time' && input.type !== 'regular') throw new BadRequestException('Invalid lesson type');
    const group = await this.access.teacherGroup(userId, input.classId);

    return this.change(userId, input.timeZone, async (data, zone) => {
      const now = new Date();
      const startsAt = zonedTimeToUtc(input.date, input.time, zone);
      assertFuture(startsAt, now);
      const id = randomUUID();
      const common = {
        id,
        classId: group.id,
        className: group.name,
        durationMin: duration,
        status: 'scheduled',
        comments: [],
        history: [],
        createdAt: now.toISOString(),
      };
      if (input.type === 'regular') {
        data.series.push({
          ...common,
          type: 'regular',
          weekday: weekdayIndexOf(input.date),
          time: input.time,
          startsOn: input.date,
        });
        await this.assertNoConflicts(userId, data, zone, group.id, (item) => item.seriesId === id);
      } else {
        data.lessons.push({ ...common, type: 'one_time', startsAt: startsAt.toISOString() });
        await this.assertNoConflicts(userId, data, zone, group.id, (item) => item.key === id, startsAt);
      }
      return { id };
    });
  }

  /**
   * Moves a lesson and records the old and new time in its history. A weekly
   * lesson moves alone (`single`) or with all following ones (`following`):
   * then the old series ends before that date and a new series continues it.
   */
  async reschedule(userId: string, input: RescheduleInput) {
    checkSlot(input.date, input.time);
    if (typeof input.key !== 'string' || !input.key) throw new BadRequestException('Lesson key is required');
    const scope = input.scope === 'following' ? 'following' : 'single';

    return this.change(userId, input.timeZone, async (data, zone) => {
      const now = new Date();
      const found = this.locate(data, input.key, zone);
      const current = found.occurrence;
      if (current.status !== 'scheduled') {
        throw new BadRequestException('Only a scheduled lesson can be moved.');
      }
      await this.access.teacherGroup(userId, current.classId);
      const duration = input.durationMin !== undefined ? checkDuration(input.durationMin) : current.durationMin;
      const startsAt = zonedTimeToUtc(input.date, input.time, zone);
      assertFuture(startsAt, now);
      if (startsAt.toISOString() === current.startsAt && duration === current.durationMin) {
        throw new BadRequestException('The lesson already takes place at this time.');
      }
      const entry = {
        fromStartsAt: current.startsAt,
        toStartsAt: startsAt.toISOString(),
        fromDurationMin: current.durationMin,
        toDurationMin: duration,
        scope: found.lesson ? 'single' : scope,
        changedAt: now.toISOString(),
        changedBy: userId,
      };

      if (found.lesson) {
        found.lesson.startsAt = startsAt.toISOString();
        found.lesson.durationMin = duration;
        found.lesson.history = [...(Array.isArray(found.lesson.history) ? found.lesson.history : []), entry];
        await this.assertNoConflicts(userId, data, zone, current.classId, (item) => item.key === current.key, startsAt);
        return { key: current.key };
      }

      const series = found.series!;
      const key = found.overrideKey!;
      if (scope === 'single') {
        const override = data.overrides[key] ?? {};
        data.overrides[key] = {
          ...override,
          movedTo: startsAt.toISOString(),
          durationMin: duration,
          history: [...(Array.isArray(override.history) ? override.history : []), entry],
        };
        await this.assertNoConflicts(userId, data, zone, current.classId, (item) => item.key === key, startsAt);
        return { key };
      }

      // "This and following": the series stops before this date, a new one goes on from the new date.
      const fromDate = current.originalDate!;
      const newId = randomUUID();
      const history = [...(Array.isArray(series.history) ? series.history : []), entry];
      series.endsBefore = fromDate;
      series.continuedBy = newId;
      series.history = history;
      // Overrides of the old series from this date on stay in the data but are no longer shown.
      data.series.push({
        id: newId,
        type: 'regular',
        classId: series.classId,
        className: series.className,
        weekday: weekdayIndexOf(input.date),
        time: input.time,
        durationMin: duration,
        status: 'scheduled',
        startsOn: input.date,
        comments: [],
        history,
        continuedFrom: series.id,
        createdAt: now.toISOString(),
      });
      await this.assertNoConflicts(userId, data, zone, current.classId, (item) => item.seriesId === newId);
      return { key: `${newId}|${input.date}|${input.time}` };
    });
  }

  async setStatus(userId: string, input: { key: string; status: string; timeZone?: string }) {
    const status = String(input.status ?? '');
    if (!['scheduled', 'completed', 'cancelled', 'no_show', 'teacher_absent'].includes(status)) {
      throw new BadRequestException('Invalid status');
    }
    return this.change(userId, input.timeZone, async (data, zone) => {
      const found = this.locate(data, String(input.key ?? ''), zone);
      const current = found.occurrence;
      await this.access.teacherGroup(userId, current.classId);
      const now = new Date();
      if (AFTER_START.includes(status as LessonStatus) && new Date(current.startsAt) > now) {
        throw new BadRequestException('This status can be set only after the lesson has started.');
      }
      if (found.lesson) {
        found.lesson.status = status;
      } else {
        const key = found.overrideKey!;
        data.overrides[key] = { ...(data.overrides[key] ?? {}), status };
      }
      // A cancelled lesson brought back must still fit in the schedule.
      if (status === 'scheduled' && current.status === 'cancelled' && new Date(current.startsAt) > now) {
        await this.assertNoConflicts(
          userId,
          data,
          zone,
          current.classId,
          (item) => item.key === current.key,
          new Date(current.startsAt),
        );
      }
      return { key: current.key, status };
    });
  }

  async addComment(userId: string, input: { key: string; text: string; timeZone?: string }) {
    const text = String(input.text ?? '').trim();
    if (!text) throw new BadRequestException('Comment is empty');
    if (text.length > 2000) throw new BadRequestException('Comment is too long');
    const [author] = await this.access.query<Record<string, string | null>>(
      'SELECT "displayName", "firstName", "lastName", email FROM users WHERE id = $1',
      [userId],
    );
    return this.change(userId, input.timeZone, async (data, zone) => {
      const found = this.locate(data, String(input.key ?? ''), zone);
      await this.access.teacherGroup(userId, found.occurrence.classId);
      const comment = {
        id: randomUUID(),
        authorRole: 'Teacher',
        authorName: author ? personName(author) : 'Teacher',
        text,
        createdAt: new Date().toISOString(),
      };
      if (found.lesson) {
        found.lesson.comments = [...(Array.isArray(found.lesson.comments) ? found.lesson.comments : []), comment];
      } else {
        const key = found.overrideKey!;
        const override = data.overrides[key] ?? {};
        data.overrides[key] = {
          ...override,
          comments: [...(Array.isArray(override.comments) ? override.comments : []), comment],
        };
      }
      return { key: found.occurrence.key, comment };
    });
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
          live: item.status === 'scheduled' && new Date(item.startsAt) <= now && new Date(item.endsAt) >= now,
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
    const now = new Date();
    const pattern = weeklyPattern(row.data, groupId, dateKeyIn(now, timeZone));
    const upcoming = expandSchedule(row.data, timeZone, now, new Date(now.getTime() + 8 * DAY_MS), new Set([groupId]))
      .filter((item) => item.regular && !item.moved);
    return pattern.map((item) => ({
      ...item,
      nextStartsAt: upcoming.find((occ) => occ.weekday === item.weekday && occ.time === item.time)?.startsAt ?? null,
    }));
  }
}
