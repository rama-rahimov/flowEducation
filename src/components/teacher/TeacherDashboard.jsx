'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/student/StudentUi';
import { apiRequest } from '@/lib/client-api';
import { lessonTypeLabel } from '@/lib/class-utils';
import { planLabel } from '@/lib/plan';
import { useI18n } from '@/components/I18nProvider';
import {
  LESSON_STATUSES,
  addDays,
  dateKeyInTimeZone,
  effectiveTimeZone,
  lessonsOnDay,
  statusLabel,
  typeLabel,
  weekdayIndexOf,
} from '@/lib/schedule';

function memberNames(classItem) {
  return (classItem?.members ?? [])
    .map((member) => (typeof member === 'string' ? member : member?.name))
    .filter(Boolean);
}

function participantsLabel(classItem, t) {
  const names = memberNames(classItem);
  if (names.length === 0) return t('tch.noStudentsYet');
  if (names.length <= 2) return names.join(', ');
  return t('tch.studentCount', { count: names.length });
}

/** Teacher home: today's lessons from the saved schedule, the next lesson and class totals. */
export default function TeacherDashboard({ user }) {
  const { t } = useI18n();
  const timeZone = useMemo(() => effectiveTimeZone(user), [user]);
  const [schedule, setSchedule] = useState(null);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.allSettled([apiRequest('/api/schedule'), apiRequest('/api/classes')]).then(
      ([scheduleResult, classResult]) => {
        if (!active) return;
        if (scheduleResult.status === 'fulfilled') setSchedule(scheduleResult.value?.data ?? null);
        if (classResult.status === 'fulfilled' && Array.isArray(classResult.value)) {
          setClasses(classResult.value);
        }
        if (scheduleResult.status === 'rejected' && classResult.status === 'rejected') {
          setError(t('tch.dashLoadFailed'));
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const classById = useMemo(() => new Map(classes.map((item) => [item.id, item])), [classes]);
  const todayKey = dateKeyInTimeZone(new Date(), timeZone);
  const today = useMemo(
    () => (schedule ? lessonsOnDay(schedule, todayKey, timeZone) : []),
    [schedule, todayKey, timeZone],
  );
  const activeToday = today.filter((lesson) => lesson.status !== LESSON_STATUSES.CANCELLED);

  // Next lesson: the first one that has not started yet, looking a week ahead.
  const nextLesson = useMemo(() => {
    if (!schedule) return null;
    const now = Date.now();
    for (let offset = 0; offset < 7; offset += 1) {
      const dateKey = addDays(todayKey, offset);
      const found = lessonsOnDay(schedule, dateKey, timeZone).find(
        (lesson) =>
          lesson.status === LESSON_STATUSES.SCHEDULED && new Date(lesson.startsAt).getTime() > now,
      );
      if (found) return { ...found, dateKey, offset };
    }
    return null;
  }, [schedule, todayKey, timeZone]);

  const studentCount = useMemo(() => {
    const ids = new Set();
    for (const item of classes) {
      for (const member of item.members ?? []) ids.add(typeof member === 'string' ? member : member?.id ?? member?.name);
    }
    ids.delete(undefined);
    return ids.size;
  }, [classes]);

  const nextLabel = nextLesson
    ? nextLesson.offset === 0
      ? nextLesson.time
      : `${t(`weekday.short.${weekdayIndexOf(nextLesson.dateKey)}`)} ${nextLesson.time}`
    : '—';

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h1 className="h3 mb-0">{t('nav.dashboard')}</h1>
        <span className="flow-badge-soft">{planLabel(user, t)}</span>
      </div>

      {error && <div className="alert alert-danger py-2">{error}</div>}

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">{t('tch.lessonsToday')}</div>
            <div className="flow-kpi mt-2">{loading ? '…' : activeToday.length}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">{t('tch.nextLesson')}</div>
            <div className="flow-kpi mt-2">{loading ? '…' : nextLabel}</div>
            {!loading && nextLesson && (
              <div className="small text-secondary text-truncate">{nextLesson.className}</div>
            )}
          </div>
        </div>
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">{t('tch.studentsInClasses')}</div>
            <div className="flow-kpi mt-2">{loading ? '…' : studentCount}</div>
            {!loading && (
              <div className="small text-secondary">
                {t('st.classCount', { count: classes.length })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flow-card p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 className="h5 mb-0">{t('common.today')}</h2>
          <Link href="/teacher/schedule" className="btn btn-sm btn-outline-secondary">
            <i className="fa-regular fa-calendar me-1" aria-hidden="true"></i>
            {t('nav.schedule')}
          </Link>
        </div>

        {loading ? (
          <div className="text-secondary py-3">{t('common.loading')}</div>
        ) : classes.length === 0 ? (
          <EmptyState
            icon="fa-users"
            title={t('tch.firstClassTitle')}
            action={<Link href="/teacher/create-class" className="btn btn-primary btn-sm">{t('tch.createClass')}</Link>}
          >
            {t('tch.firstClassText')}
          </EmptyState>
        ) : today.length === 0 ? (
          <EmptyState
            icon="fa-calendar-check"
            title={t('tch.noLessonsToday')}
            action={<Link href="/teacher/schedule" className="btn btn-primary btn-sm">{t('tch.planLesson')}</Link>}
          >
            {t('tch.noLessonsTodayText')}
          </EmptyState>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0 flow-table-even">
              <thead>
                <tr>
                  <th>{t('common.time')}</th>
                  <th>{t('st.class')}</th>
                  <th>{t('st.type')}</th>
                  <th>{t('tch.participants')}</th>
                  <th>{t('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {today.map((lesson) => {
                  const classItem = classById.get(lesson.classId);
                  return (
                    <tr key={lesson.key}>
                      <td>
                        {lesson.time}
                        <div className="small text-secondary">{t('common.minutes', { n: lesson.durationMin })}</div>
                      </td>
                      <td>{classItem?.name ?? lesson.className}</td>
                      <td>{classItem ? lessonTypeLabel(classItem, t) : typeLabel(lesson.type, t)}</td>
                      <td>{classItem ? participantsLabel(classItem, t) : '—'}</td>
                      <td>
                        <span
                          className={`badge rounded-pill ${
                            lesson.status === LESSON_STATUSES.COMPLETED
                              ? 'bg-success'
                              : lesson.status !== LESSON_STATUSES.SCHEDULED
                                ? 'bg-secondary'
                                : 'bg-info text-dark'
                          }`}
                        >
                          {statusLabel(lesson.status, t)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
