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

export interface Occurrence {
  key: string;
  classId: string;
  className: string;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  status: string;
  regular: boolean;
  weekday?: number;
  time?: string;
}

type Json = Record<string, unknown>;

/** Expands a schedule into lessons that start between `from` and `to`. */
export function expandSchedule(
  data: Json,
  timeZone: string,
  from: Date,
  to: Date,
  classIds: Set<string>,
): Occurrence[] {
  const result: Occurrence[] = [];
  const lessons = Array.isArray(data?.lessons) ? (data.lessons as Json[]) : [];
  const series = Array.isArray(data?.series) ? (data.series as Json[]) : [];
  const overrides = (data?.overrides && typeof data.overrides === 'object' ? data.overrides : {}) as Record<string, Json>;

  for (const lesson of lessons) {
    const classId = String(lesson?.classId ?? '');
    if (!classIds.has(classId) || !lesson.startsAt) continue;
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
      status: String(lesson.status ?? 'scheduled'),
      regular: false,
    });
  }

  const firstDay = addDays(dateKeyIn(from, timeZone), -1);
  const lastDay = dateKeyIn(to, timeZone);
  for (const item of series) {
    const classId = String(item?.classId ?? '');
    if (!classIds.has(classId) || !Number.isInteger(item.weekday) || !item.time) continue;
    const duration = Number(item.durationMin) || 30;
    for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
      if (weekdayIndexOf(day) !== item.weekday) continue;
      const start = zonedTimeToUtc(day, String(item.time), timeZone);
      const end = new Date(start.getTime() + duration * 60000);
      if (end < from || start > to) continue;
      const key = `${item.id}|${day}|${item.time}`;
      result.push({
        key,
        classId,
        className: String(item.className ?? ''),
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        durationMin: duration,
        status: String(overrides[key]?.status ?? item.status ?? 'scheduled'),
        regular: true,
        weekday: Number(item.weekday),
        time: String(item.time),
      });
    }
  }

  return result.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Weekly pattern of a class: "Mon 18:00 · 60 min" items in the teacher's zone. */
export function weeklyPattern(data: Json, classId: string) {
  const series = Array.isArray(data?.series) ? (data.series as Json[]) : [];
  return series
    .filter((item) => String(item?.classId ?? '') === classId && Number.isInteger(item.weekday) && item.time && item.status !== 'canceled')
    .map((item) => ({
      weekday: Number(item.weekday),
      time: String(item.time),
      durationMin: Number(item.durationMin) || 30,
    }))
    .sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
}
