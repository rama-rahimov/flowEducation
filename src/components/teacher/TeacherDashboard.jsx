'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/student/StudentUi';
import { apiRequest } from '@/lib/client-api';
import { lessonTypeLabel } from '@/lib/class-utils';
import { planLabel } from '@/lib/plan';
import {
  LESSON_STATUSES,
  WEEKDAYS,
  addDays,
  dateKeyInTimeZone,
  effectiveTimeZone,
  lessonsOnDay,
  statusLabel,
  weekdayIndexOf,
} from '@/lib/schedule';

function memberNames(classItem) {
  return (classItem?.members ?? [])
    .map((member) => (typeof member === 'string' ? member : member?.name))
    .filter(Boolean);
}

function participantsLabel(classItem) {
  const names = memberNames(classItem);
  if (names.length === 0) return 'No students yet';
  if (names.length <= 2) return names.join(', ');
  return `${names.length} students`;
}

/** Teacher home: today's lessons from the saved schedule, the next lesson and class totals. */
export default function TeacherDashboard({ user }) {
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
          setError('Could not load your dashboard. Please refresh the page.');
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
      : `${WEEKDAYS[weekdayIndexOf(nextLesson.dateKey)].short} ${nextLesson.time}`
    : '—';

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h1 className="h3 mb-0">Dashboard</h1>
        <span className="flow-badge-soft">{planLabel(user)}</span>
      </div>

      {error && <div className="alert alert-danger py-2">{error}</div>}

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">Lessons today</div>
            <div className="flow-kpi mt-2">{loading ? '…' : activeToday.length}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">Next lesson</div>
            <div className="flow-kpi mt-2">{loading ? '…' : nextLabel}</div>
            {!loading && nextLesson && (
              <div className="small text-secondary text-truncate">{nextLesson.className}</div>
            )}
          </div>
        </div>
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">Students in classes</div>
            <div className="flow-kpi mt-2">{loading ? '…' : studentCount}</div>
            {!loading && (
              <div className="small text-secondary">
                {classes.length} {classes.length === 1 ? 'class' : 'classes'}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flow-card p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 className="h5 mb-0">Today</h2>
          <Link href="/teacher/schedule" className="btn btn-sm btn-outline-secondary">
            <i className="fa-regular fa-calendar me-1" aria-hidden="true"></i>
            Schedule
          </Link>
        </div>

        {loading ? (
          <div className="text-secondary py-3">Loading…</div>
        ) : classes.length === 0 ? (
          <EmptyState
            icon="fa-users"
            title="Start with your first class"
            action={<Link href="/teacher/create-class" className="btn btn-primary btn-sm">Create class</Link>}
          >
            Create a class and add students, then plan lessons in the schedule. Today&apos;s lessons will show up here.
          </EmptyState>
        ) : today.length === 0 ? (
          <EmptyState
            icon="fa-calendar-check"
            title="No lessons today"
            action={<Link href="/teacher/schedule" className="btn btn-primary btn-sm">Plan a lesson</Link>}
          >
            Lessons you schedule for today will be listed here.
          </EmptyState>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0 flow-table-even">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Class</th>
                  <th>Type</th>
                  <th>Participants</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {today.map((lesson) => {
                  const classItem = classById.get(lesson.classId);
                  return (
                    <tr key={lesson.key}>
                      <td>
                        {lesson.time}
                        <div className="small text-secondary">{lesson.durationMin} min</div>
                      </td>
                      <td>{classItem?.name ?? lesson.className}</td>
                      <td>{classItem ? lessonTypeLabel(classItem) : lesson.typeLabel}</td>
                      <td>{classItem ? participantsLabel(classItem) : '—'}</td>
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
                          {statusLabel(lesson.status)}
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
