// Time zones for profile and invite forms: every IANA zone the browser knows,
// labelled with its current UTC offset and sorted by it.

const FALLBACK_ZONES = [
  'Europe/Moscow', 'Asia/Baku', 'Europe/Berlin', 'Europe/London',
  'America/New_York', 'Asia/Dubai', 'UTC',
];

/** Minutes east of UTC for a zone right now (DST included). */
export function timeZoneOffsetMinutes(timeZone, at = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at);
    const get = (type) => Number(parts.find((part) => part.type === type)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return Math.round((asUtc - at.getTime()) / 60000);
  } catch {
    return 0;
  }
}

export function formatOffset(minutes) {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

export function timeZoneLabel(timeZone) {
  return `(${formatOffset(timeZoneOffsetMinutes(timeZone))}) ${timeZone.replace(/_/g, ' ')}`;
}

export function isValidTimeZone(value) {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The time zone of this device, or '' when unknown. */
export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

let cached = null;

/** [{ value, label }] for every zone, sorted by UTC offset, then name. */
export function timeZoneOptions(extra) {
  if (!cached) {
    let zones = FALLBACK_ZONES;
    try {
      if (typeof Intl.supportedValuesOf === 'function') zones = Intl.supportedValuesOf('timeZone');
    } catch {
      // older browsers: short list
    }
    if (!zones.includes('UTC')) zones = [...zones, 'UTC'];
    cached = zones
      .map((value) => ({ value, offset: timeZoneOffsetMinutes(value), label: timeZoneLabel(value) }))
      .sort((a, b) => a.offset - b.offset || a.value.localeCompare(b.value))
      .map(({ value, label }) => ({ value, label }));
  }
  if (extra && !cached.some((item) => item.value === extra) && isValidTimeZone(extra)) {
    return [...cached, { value: extra, label: timeZoneLabel(extra) }];
  }
  return cached;
}

export const DEFAULT_STUDENT_TIMEZONE = 'Asia/Baku';
