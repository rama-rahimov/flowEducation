export const WEEKDAYS = [
  { index: 0, short: 'Mon', name: 'Monday' },
  { index: 1, short: 'Tue', name: 'Tuesday' },
  { index: 2, short: 'Wed', name: 'Wednesday' },
  { index: 3, short: 'Thu', name: 'Thursday' },
  { index: 4, short: 'Fri', name: 'Friday' },
  { index: 5, short: 'Sat', name: 'Saturday' },
  { index: 6, short: 'Sun', name: 'Sunday' },
];

export const DEFAULT_WORK_START = '10:00';
export const DEFAULT_WORK_END = '21:00';

export const LESSON_STATUSES = {
  SCHEDULED: 'scheduled',
  COMPLETED: 'completed',
  CANCELED: 'canceled',
};

const formatterCache = new Map();

function getFormatter(options) {
  const key = JSON.stringify(options);
  if (!formatterCache.has(key)) {
    formatterCache.set(key, new Intl.DateTimeFormat('en-US', options));
  }
  return formatterCache.get(key);
}

function partsToMap(parts) {
  return parts.reduce((result, part) => {
    if (part.type !== 'literal') result[part.type] = part.value;
    return result;
  }, {});
}

export function dateKeyInTimeZone(date, timeZone) {
  const parts = partsToMap(
    getFormatter({
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date),
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function formatUtcDateKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`;
}

export function mondayOf(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return formatUtcDateKey(date);
}

export function addDays(dateKey, amount) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + amount);
  return formatUtcDateKey(date);
}

export function weekdayIndexOf(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

function formatShortDate(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const label = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));

  return `${label}.`;
}

export function formatWeekRange(startKey) {
  return `${formatShortDate(startKey)} - ${formatShortDate(addDays(startKey, 6))}`;
}

export function dayHeading(dateKey) {
  const [, , day] = dateKey.split('-').map(Number);
  return `${WEEKDAYS[weekdayIndexOf(dateKey)].short}, ${day}`;
}

export function timezoneLabel(timeZone, date = new Date()) {
  try {
    const parts = getFormatter({ timeZone, timeZoneName: 'shortOffset' }).formatToParts(date);
    const raw = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'UTC';
    const offset = raw === 'GMT' ? 'UTC' : raw.replace('GMT', 'UTC');
    return `${timeZone} (${offset})`;
  } catch {
    return timeZone;
  }
}

export function minutesFromTime(value) {
  const [hours, minutes] = String(value).split(':').map(Number);
  return hours * 60 + (minutes ?? 0);
}

export function timeFromMinutes(total) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function buildTimeSlots(start, end) {
  const from = minutesFromTime(start);
  const to = minutesFromTime(end);
  const slots = [];

  for (let minutes = from; minutes <= to; minutes += 60) {
    slots.push(timeFromMinutes(minutes));
  }

  return slots;
}

function timezoneOffsetMs(date, timeZone) {
  const parts = partsToMap(
    getFormatter({
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date),
  );

  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second),
  );

  return localAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function zonedTimeToUtc(dateKey, time, timeZone) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hours, minutes] = String(time).split(':').map(Number);
  const localAsUtc = Date.UTC(year, month - 1, day, hours, minutes);
  let result = new Date(localAsUtc - timezoneOffsetMs(new Date(localAsUtc), timeZone));
  result = new Date(localAsUtc - timezoneOffsetMs(result, timeZone));
  return result.toISOString();
}

export function zonedParts(iso, timeZone) {
  const parts = partsToMap(
    getFormatter({
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(iso)),
  );

  const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
  const time = `${String(Number(parts.hour) % 24).padStart(2, '0')}:${parts.minute}`;

  return { dateKey, time, weekdayIndex: weekdayIndexOf(dateKey) };
}

export function effectiveTimeZone(user) {
  const candidate = user?.timezone;
  if (candidate && typeof candidate === 'string') {
    try {
      getFormatter({ timeZone: candidate }).resolvedOptions();
      return candidate;
    } catch {
      // Fall through to the role default when a stored timezone is invalid.
    }
  }

  return Number(user?.role) === 2 ? 'Europe/Moscow' : 'Asia/Baku';
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function statusLabel(status) {
  if (status === LESSON_STATUSES.COMPLETED) return 'Completed';
  if (status === LESSON_STATUSES.CANCELED) return 'Canceled';
  return 'Scheduled';
}

/**
 * Lessons of one day (in the given time zone) from a saved schedule
 * `{ lessons, series, overrides }`: one-time lessons plus weekly ones,
 * with per-day overrides applied, sorted by time.
 */
export function lessonsOnDay(raw, dateKey, timeZone) {
  const schedule = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const overrides = schedule.overrides && typeof schedule.overrides === 'object' ? schedule.overrides : {};
  const result = [];

  for (const lesson of Array.isArray(schedule.lessons) ? schedule.lessons : []) {
    if (!lesson?.startsAt) continue;
    const parts = zonedParts(lesson.startsAt, timeZone);
    if (parts.dateKey !== dateKey) continue;
    result.push({
      key: lesson.id ?? `${lesson.startsAt}-${lesson.classId}`,
      time: parts.time,
      startsAt: lesson.startsAt,
      classId: lesson.classId ?? null,
      className: lesson.className ?? 'Lesson',
      durationMin: Number(lesson.durationMin) || 30,
      status: lesson.status ?? LESSON_STATUSES.SCHEDULED,
      typeLabel: 'One-time',
    });
  }

  const weekday = weekdayIndexOf(dateKey);
  for (const series of Array.isArray(schedule.series) ? schedule.series : []) {
    if (!series?.time || series.weekday !== weekday) continue;
    const key = `${series.id}|${dateKey}|${series.time}`;
    const override = overrides[key] ?? {};
    result.push({
      key,
      time: series.time,
      startsAt: zonedTimeToUtc(dateKey, series.time, timeZone),
      classId: series.classId ?? null,
      className: series.className ?? 'Lesson',
      durationMin: Number(series.durationMin) || 30,
      status: override.status ?? series.status ?? LESSON_STATUSES.SCHEDULED,
      typeLabel: 'Regular',
    });
  }

  return result.sort((a, b) => a.time.localeCompare(b.time));
}
