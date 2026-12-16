import { defaultT } from '@/lib/i18n/messages';
import { intlLocale } from '@/lib/i18n/config';

// English names; in the interface use t(`weekday.short.${index}`) / weekday.name.N.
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

/** Lesson statuses. The scheduling type (one-time / regular) is a separate field. */
export const LESSON_STATUSES = {
  SCHEDULED: 'scheduled',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no_show',
  TEACHER_ABSENT: 'teacher_absent',
};

// English labels (used to recognise statuses); show t(`sched.status.${status}`).
export const STATUS_LABELS = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
  teacher_absent: 'Teacher absent',
};

/** Statuses that make sense only once the lesson has started (the API checks it too). */
export const AFTER_START_STATUSES = [
  LESSON_STATUSES.COMPLETED,
  LESSON_STATUSES.NO_SHOW,
  LESSON_STATUSES.TEACHER_ABSENT,
];

export const LESSON_TYPES = {
  ONE_TIME: 'one_time',
  REGULAR: 'regular',
};

/** Maps old values ("canceled") onto the current statuses. */
export function normalizeStatus(value) {
  const raw = String(value ?? '').toLowerCase();
  if (STATUS_LABELS[raw]) return raw;
  if (raw === 'canceled' || raw.startsWith('canceled_')) return LESSON_STATUSES.CANCELLED;
  if (raw === 'no_show_student') return LESSON_STATUSES.NO_SHOW;
  if (raw === 'no_show_teacher') return LESSON_STATUSES.TEACHER_ABSENT;
  return LESSON_STATUSES.SCHEDULED;
}

export function typeLabel(type, t = defaultT) {
  return type === LESSON_TYPES.REGULAR ? t('sched.type.regular') : t('sched.type.oneTime');
}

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

function formatShortDate(dateKey, t = defaultT) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const label = new Intl.DateTimeFormat(intlLocale(t.locale), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));

  return label;
}

export function formatWeekRange(startKey, t = defaultT) {
  return `${formatShortDate(startKey, t)} – ${formatShortDate(addDays(startKey, 6), t)}`;
}

export function dayHeading(dateKey, t = defaultT) {
  const [, , day] = dateKey.split('-').map(Number);
  return `${t(`weekday.short.${weekdayIndexOf(dateKey)}`)}, ${day}`;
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

export function statusLabel(status, t = defaultT) {
  return t(`sched.status.${normalizeStatus(status)}`);
}

/** Whether a weekly series has a lesson on `dateKey` (it may start later or end earlier). */
export function seriesActiveOn(series, dateKey) {
  if (series?.startsOn && dateKey < series.startsOn) return false;
  if (series?.endsBefore && dateKey >= series.endsBefore) return false;
  return true;
}

/**
 * Lessons between two days (inclusive, in the given time zone) from a saved
 * schedule `{ lessons, series, overrides }`: one-time lessons, weekly ones
 * within their start/end dates, and weekly lessons moved on their own (at
 * their new time). Same rules as expandSchedule in the API.
 */
export function scheduleOccurrences(raw, fromKey, toKey, timeZone) {
  const schedule = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const overrides = schedule.overrides && typeof schedule.overrides === 'object' ? schedule.overrides : {};
  const allSeries = (Array.isArray(schedule.series) ? schedule.series : []).filter(
    (series) => series?.time && Number.isInteger(series.weekday),
  );
  const result = [];

  for (const lesson of Array.isArray(schedule.lessons) ? schedule.lessons : []) {
    if (!lesson?.startsAt) continue;
    const parts = zonedParts(lesson.startsAt, timeZone);
    if (parts.dateKey < fromKey || parts.dateKey > toKey) continue;
    result.push({
      ...lesson,
      key: lesson.id ?? `${lesson.startsAt}-${lesson.classId}`,
      source: 'once',
      type: LESSON_TYPES.ONE_TIME,
      typeLabel: typeLabel(LESSON_TYPES.ONE_TIME),
      dateKey: parts.dateKey,
      time: parts.time,
      classId: lesson.classId ?? null,
      className: lesson.className ?? 'Lesson',
      durationMin: Number(lesson.durationMin) || 30,
      status: normalizeStatus(lesson.status),
      comments: Array.isArray(lesson.comments) ? lesson.comments : [],
      history: Array.isArray(lesson.history) ? lesson.history : [],
    });
  }

  function seriesItem(series, originalDate, startsAt, override) {
    const parts = zonedParts(startsAt, timeZone);
    const key = `${series.id}|${originalDate}|${series.time}`;
    return {
      ...series,
      key,
      overrideKey: key,
      seriesId: series.id,
      originalDate,
      source: 'series',
      type: LESSON_TYPES.REGULAR,
      typeLabel: typeLabel(LESSON_TYPES.REGULAR),
      moved: Boolean(override.movedTo),
      startsAt,
      dateKey: parts.dateKey,
      time: parts.time,
      classId: series.classId ?? null,
      className: series.className ?? 'Lesson',
      durationMin: Number(override.durationMin) || Number(series.durationMin) || 30,
      status: normalizeStatus(override.status ?? series.status),
      comments: override.comments ?? series.comments ?? [],
      // A series' own history (a "this and following" move) is shown on the series that continues it.
      history: [
        ...(series.continuedFrom && Array.isArray(series.history) ? series.history : []),
        ...(override.history ?? []),
      ],
    };
  }

  for (let day = fromKey; day <= toKey; day = addDays(day, 1)) {
    const weekday = weekdayIndexOf(day);
    for (const series of allSeries) {
      if (series.weekday !== weekday || !seriesActiveOn(series, day)) continue;
      const override = overrides[`${series.id}|${day}|${series.time}`] ?? {};
      if (override.movedTo) continue;
      result.push(seriesItem(series, day, zonedTimeToUtc(day, series.time, timeZone), override));
    }
  }

  const seriesById = new Map(allSeries.map((series) => [series.id, series]));
  for (const [key, override] of Object.entries(overrides)) {
    if (!override?.movedTo) continue;
    const [seriesId, originalDate, time] = key.split('|');
    const series = seriesById.get(seriesId);
    if (!series || series.time !== time || weekdayIndexOf(originalDate) !== series.weekday) continue;
    if (!seriesActiveOn(series, originalDate)) continue;
    const moved = zonedParts(override.movedTo, timeZone);
    if (moved.dateKey < fromKey || moved.dateKey > toKey) continue;
    result.push(seriesItem(series, originalDate, override.movedTo, override));
  }

  return result.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Lessons of one day (in the given time zone), sorted by time. */
export function lessonsOnDay(raw, dateKey, timeZone) {
  return scheduleOccurrences(raw, dateKey, dateKey, timeZone);
}
