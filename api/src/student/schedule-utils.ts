/**
 * Time-zone helpers for teacher schedules. Same rules as src/lib/schedule.js:
 * weekly series are written as weekday (0 = Monday) + "HH:MM" in the
 * teacher's time zone; one-time lessons carry an ISO start.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let item = formatters.get(timeZone);
  if (!item) {
    item = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, item);
  }
  return item;
}

export function validTimeZone(value: unknown, fallback = 'UTC') {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value;
  } catch {
    return fallback;
  }
}

function parts(date: Date, timeZone: string) {
  const map: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return map;
}

export function dateKeyIn(date: Date, timeZone: string) {
  const p = parts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

function offsetMs(date: Date, timeZone: string) {
  const p = parts(date, timeZone);
  const localAsUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour) % 24,
    Number(p.minute),
    Number(p.second),
  );
  return localAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function zonedTimeToUtc(dateKey: string, time: string, timeZone: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hours, minutes] = String(time).split(':').map(Number);
  const localAsUtc = Date.UTC(year, month - 1, day, hours, minutes);
  let result = new Date(localAsUtc - offsetMs(new Date(localAsUtc), timeZone));
  result = new Date(localAsUtc - offsetMs(result, timeZone));
  return result;
}

export function addDays(dateKey: string, amount: number) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** 0 = Monday ... 6 = Sunday */
export function weekdayIndexOf(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** Lesson statuses. The scheduling type (one-time / regular) is kept apart in `type`. */
export const LESSON_STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show', 'teacher_absent'] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];
export const LESSON_TYPES = ['one_time', 'regular'] as const;
export type LessonKind = (typeof LESSON_TYPES)[number];

/** Maps old and unknown status values onto the current ones. */
export function normalizeStatus(value: unknown): LessonStatus {
  const raw = String(value ?? '').toLowerCase();
  if ((LESSON_STATUSES as readonly string[]).includes(raw)) return raw as LessonStatus;
  if (raw === 'canceled' || raw.startsWith('canceled_') || raw.startsWith('cancelled_')) return 'cancelled';
  if (raw === 'no_show_student' || raw === 'no-show') return 'no_show';
  if (raw === 'no_show_teacher') return 'teacher_absent';
  return 'scheduled';
}

export interface Occurrence {
  key: string;
  classId: string;
  className: string;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  status: LessonStatus;
  type: LessonKind;
  regular: boolean;
  /** Regular lessons: the weekly series and the date (teacher's zone) it was planned for. */
  seriesId?: string;
  originalDate?: string;
  /** A regular lesson moved to another time on its own. */
  moved?: boolean;
  weekday?: number;
  time?: string;
}

type Json = Record<string, unknown>;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY.test(value);
}

/** Whether a weekly series has a lesson on `dateKey` (its own start/end dates included). */
export function seriesActiveOn(series: Json, dateKey: string) {
  if (isDateKey(series.startsOn) && dateKey < series.startsOn) return false;
  if (isDateKey(series.endsBefore) && dateKey >= series.endsBefore) return false;
  return true;
}

/** Splits an occurrence key of a weekly series: "<seriesId>|<YYYY-MM-DD>|<HH:MM>". */
export function parseSeriesKey(key: string) {
  const [seriesId, dateKey, time] = key.split('|');
  if (!seriesId || !isDateKey(dateKey) || !time) return null;
  return { seriesId, dateKey, time };
}

/**
 * Expands a schedule into lessons that start between `from` and `to`.
 * `classIds` = null keeps lessons of every class.
 */
export function expandSchedule(
  data: Json,
  timeZone: string,
  from: Date,
  to: Date,
  classIds: Set<string> | null,
): Occurrence[] {
  const result: Occurrence[] = [];
  const lessons = Array.isArray(data?.lessons) ? (data.lessons as Json[]) : [];
  const series = Array.isArray(data?.series) ? (data.series as Json[]) : [];
  const overrides = (data?.overrides && typeof data.overrides === 'object' ? data.overrides : {}) as Record<string, Json>;
  const wanted = (classId: string) => (classIds ? classIds.has(classId) : Boolean(classId));

  for (const lesson of lessons) {
    const classId = String(lesson?.classId ?? '');
    if (!wanted(classId) || !lesson.startsAt) continue;
    const start = new Date(String(lesson.startsAt));
    if (Number.isNaN(start.getTime())) continue;
    const duration = Number(lesson.durationMin) || 30;
    const end = new Date(start.getTime() + duration * 60000);
    if (end < from || start > to) continue;
    result.push({
      key: String(lesson.id ?? `${classId}-${start.toISOString()}`),
      classId,
      className: String(lesson.className ?? ''),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      durationMin: duration,
      status: normalizeStatus(lesson.status),
      type: 'one_time',
      regular: false,
    });
  }

  const seriesById = new Map<string, Json>();
  const firstDay = addDays(dateKeyIn(from, timeZone), -1);
  const lastDay = addDays(dateKeyIn(to, timeZone), 1);
  for (const item of series) {
    const classId = String(item?.classId ?? '');
    if (!wanted(classId) || !Number.isInteger(item.weekday) || !item.time) continue;
    seriesById.set(String(item.id), item);
    const duration = Number(item.durationMin) || 30;
    for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
      if (weekdayIndexOf(day) !== item.weekday || !seriesActiveOn(item, day)) continue;
      const key = `${item.id}|${day}|${item.time}`;
      // A lesson moved on its own is listed below, at its new time.
      if (overrides[key]?.movedTo) continue;
      const start = zonedTimeToUtc(day, String(item.time), timeZone);
      const end = new Date(start.getTime() + duration * 60000);
      if (end < from || start > to) continue;
      result.push({
        key,
        classId,
        className: String(item.className ?? ''),
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        durationMin: duration,
        status: normalizeStatus(overrides[key]?.status ?? item.status),
        type: 'regular',
        regular: true,
        seriesId: String(item.id),
        originalDate: day,
        weekday: Number(item.weekday),
        time: String(item.time),
      });
    }
  }

  for (const [key, override] of Object.entries(overrides)) {
    if (!override?.movedTo) continue;
    const parsed = parseSeriesKey(key);
    const item = parsed ? seriesById.get(parsed.seriesId) : undefined;
    if (!parsed || !item || item.time !== parsed.time || weekdayIndexOf(parsed.dateKey) !== item.weekday) continue;
    if (!seriesActiveOn(item, parsed.dateKey)) continue;
    const start = new Date(String(override.movedTo));
    if (Number.isNaN(start.getTime())) continue;
    const duration = Number(override.durationMin) || Number(item.durationMin) || 30;
    const end = new Date(start.getTime() + duration * 60000);
    if (end < from || start > to) continue;
    result.push({
      key,
      classId: String(item.classId),
      className: String(item.className ?? ''),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      durationMin: duration,
      status: normalizeStatus(override.status ?? item.status),
      type: 'regular',
      regular: true,
      seriesId: parsed.seriesId,
      originalDate: parsed.dateKey,
      moved: true,
      weekday: Number(item.weekday),
      time: String(item.time),
    });
  }

  return result.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Weekly pattern of a class: "Mon 18:00 · 60 min" items in the teacher's zone. */
export function weeklyPattern(data: Json, classId: string, today?: string) {
  const series = Array.isArray(data?.series) ? (data.series as Json[]) : [];
  return series
    .filter(
      (item) =>
        String(item?.classId ?? '') === classId &&
        Number.isInteger(item.weekday) &&
        item.time &&
        normalizeStatus(item.status) !== 'cancelled' &&
        // A series moved "from this date on" stops repeating; its successor is listed instead.
        !(today && isDateKey(item.endsBefore) && item.endsBefore <= today),
    )
    .map((item) => ({
      weekday: Number(item.weekday),
      time: String(item.time),
      durationMin: Number(item.durationMin) || 30,
    }))
    .sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
}
