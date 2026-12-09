'use client';

import { WEEKDAYS } from '@/lib/schedule';
import { formatTime, formatWeekday } from '@/lib/student';

/** "Mon 18:00 · Wed 18:00" from a class's weekly pattern, in the student's time zone. */
export function patternText(pattern, timeZone) {
  if (!pattern?.length) return '';
  return pattern
    .map((item) => (item.nextStartsAt
      ? `${formatWeekday(item.nextStartsAt, timeZone)} ${formatTime(item.nextStartsAt, timeZone)}`
      : `${WEEKDAYS[item.weekday]?.short ?? ''} ${item.time}`))
    .join(' · ');
}

export default function ClassScheduleSummary({ pattern, timeZone, emptyText = 'No regular lessons yet' }) {
  const text = patternText(pattern, timeZone);
  return (
    <span className={text ? '' : 'text-secondary'}>
      <i className="fa-regular fa-clock me-2" aria-hidden="true"></i>
      {text || emptyText}
    </span>
  );
}
