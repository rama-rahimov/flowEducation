'use client';

import { WEEKDAYS } from '@/lib/schedule';
import { formatTime, formatWeekday } from '@/lib/student';
import { useI18n } from '@/components/I18nProvider';
import { defaultT } from '@/lib/i18n/messages';

/** "Mon 18:00 · Wed 18:00" from a class's weekly pattern, in the student's time zone. */
export function patternText(pattern, timeZone, t = defaultT) {
  if (!pattern?.length) return '';
  return pattern
    .map((item) => (item.nextStartsAt
      ? `${formatWeekday(item.nextStartsAt, timeZone, 'short', t)} ${formatTime(item.nextStartsAt, timeZone, t)}`
      : `${WEEKDAYS[item.weekday] ? t(`weekday.short.${item.weekday}`) : ''} ${item.time}`))
    .join(' · ');
}

export default function ClassScheduleSummary({ pattern, timeZone, emptyText }) {
  const { t } = useI18n();
  const text = patternText(pattern, timeZone, t);
  return (
    <span className={text ? '' : 'text-secondary'}>
      <i className="fa-regular fa-clock me-2" aria-hidden="true"></i>
      {text || emptyText || t('st.noRegular')}
    </span>
  );
}
