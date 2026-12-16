'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import StudentLessonRunner from '@/components/student/StudentLessonRunner';
import { AssignmentStatus, LoadingBlock } from '@/components/student/StudentUi';
import { assignmentState as stateOf } from '@/lib/student-assignment';
import { dueLabel, formatDate, relativeTime, studentApi, userTimeZone } from '@/lib/student';
import { useI18n } from '@/components/I18nProvider';

export default function StudentAssignmentPage({ assignmentId, user }) {
  const { t } = useI18n();
  const timeZone = userTimeZone(user);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    studentApi.assignment(assignmentId).then(setData).catch((loadError) => setError(loadError.message));
  }, [assignmentId]);

  async function retry() {
    setBusy(true);
    try {
      setData(await studentApi.retryAssignment(assignmentId));
      setError('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (retryError) {
      setError(retryError.message);
    } finally {
      setBusy(false);
    }
  }

  const attemptsLeft = data?.settings?.allowRetry
    ? data.settings.maxAttempts > 0 ? Math.max(0, data.settings.maxAttempts - (data.attemptCount ?? 0)) : null
    : 0;

  const onChange = useCallback((attempt, full) => {
    setData((current) => (full ? { ...current, ...full, material: current.material } : current && {
      ...current,
      attempt: { ...current.attempt, ...attempt },
      state: stateOf(current, attempt),
    }));
  }, []);

  return (
    <div className="flow-st-page">
      <Link href="/student/assignments" className="btn btn-link btn-sm p-0 mb-3 text-decoration-none">
        <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>{t('nav.assignments')}
      </Link>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!data && !error && <LoadingBlock label={t('st.openingAssignment')} />}
      {data && (
        <StudentLessonRunner
          key={data.attempt?.id ?? 'new'}
          material={data.material}
          reveal={Boolean(data.reveal)}
          retry={data.canRetry && !busy ? {
            label: attemptsLeft === null ? t('st.tryAgain') : t('st.tryAgainLeft', { left: attemptsLeft }),
            onClick: retry,
          } : undefined}
          initialAttempt={data.attempt}
          mode="assignment"
          assignmentId={data.id}
          timeZone={timeZone}
          onChange={onChange}
          intro={(
            <section className="flow-card p-4 mb-3">
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                <div className="flow-min-0">
                  <div className="flow-mb-eyebrow">{data.className}</div>
                  <h1 className="h4 mb-1">{data.title}</h1>
                  {(data.sectionTitle || data.material?.title) && (
                    <div className="small mb-1">
                      {data.sectionTitle && <span className="flow-homework-tag me-2"><i className="fa-solid fa-house-laptop me-1" aria-hidden="true"></i>{data.sectionTitle}</span>}
                      <span className="text-secondary">{data.material?.title}</span>
                    </div>
                  )}
                  <div className="text-secondary small d-flex flex-wrap gap-3">
                    <span><i className="fa-solid fa-chalkboard-user me-1" aria-hidden="true"></i>{data.teacherName}</span>
                    <span><i className="fa-regular fa-calendar me-1" aria-hidden="true"></i>{t('st.given', { date: formatDate(data.createdAt, timeZone, t) })}</span>
                    <span><i className="fa-solid fa-list-check me-1" aria-hidden="true"></i>{t('st.exerciseCount', { count: data.exerciseCount ?? 0 })}</span>
                    <span>
                      <i className="fa-solid fa-rotate me-1" aria-hidden="true"></i>
                      {data.settings?.allowRetry
                        ? (data.settings.maxAttempts > 0
                          ? t('st.attemptOf', { n: Math.max(1, data.attemptCount ?? 1), max: data.settings.maxAttempts })
                          : t('st.attempt', { n: Math.max(1, data.attemptCount ?? 1) }))
                        : t('st.oneAttempt')}
                    </span>
                    <span className={data.state === 'overdue' ? 'text-danger fw-semibold' : ''}>
                      <i className="fa-regular fa-clock me-1" aria-hidden="true"></i>
                      {dueLabel(data.dueAt, timeZone, t)}
                      {data.dueAt && ['not_started', 'in_progress', 'overdue'].includes(data.state) ? ` (${relativeTime(data.dueAt, t)})` : ''}
                    </span>
                  </div>
                </div>
                <AssignmentStatus state={data.state} late={data.late} />
              </div>
              {data.instructions && (
                <div className="flow-exercise-instructions mt-3 mb-0">
                  <i className="fa-solid fa-circle-info me-2" aria-hidden="true"></i>
                  {data.instructions}
                </div>
              )}
              {data.state === 'overdue' && (
                <div className="alert alert-warning py-2 small mt-3 mb-0">
                  {t('st.overdueNote')}
                </div>
              )}
            </section>
          )}
        />
      )}
    </div>
  );
}
