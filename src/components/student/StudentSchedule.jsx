'use client';

import { useEffect, useMemo, useState } from 'react';
import { formatDayLabel, studentApi, userTimeZone } from '@/lib/student';
import { timezoneLabel } from '@/lib/schedule';
import { useI18n } from '@/components/I18nProvider';
import { EmptyState, LoadingBlock, PageHeader, UpcomingList } from '@/components/student/StudentUi';

/** Lessons of all the student's classes for the next weeks, grouped by day. */
export default function StudentSchedule({ user }) {
  const { t } = useI18n();
  const timeZone = userTimeZone(user);
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    studentApi.schedule(28).then(setItems).catch((loadError) => setError(loadError.message));
  }, []);

  const days = useMemo(() => {
    const groups = new Map();
    for (const item of items ?? []) {
      const label = formatDayLabel(item.startsAt, timeZone, t);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(item);
    }
    return [...groups.entries()];
  }, [items, timeZone, t]);

  return (
    <div className="flow-st-page">
      <PageHeader title={t('nav.schedule')} subtitle={t('st.scheduleSubtitle', { zone: timezoneLabel(timeZone) })} />
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!items && !error && <LoadingBlock />}
      {items && !items.length && (
        <EmptyState icon="fa-calendar-days" title={t('st.noLessonsPlanned')}>
          {t('st.noLessonsPlannedText')}
        </EmptyState>
      )}
      {days.length > 0 && (
        <div className="row g-3">
          {days.map(([label, list]) => (
            <div className="col-md-6 col-xl-4" key={label}>
              <section className="flow-card p-3 h-100">
                <h2 className="h6 mb-2">{label}</h2>
                <UpcomingList items={list} timeZone={timeZone} />
              </section>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
