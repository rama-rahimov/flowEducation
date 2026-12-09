'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AssignmentStatus, EmptyState, LoadingBlock, PageHeader, ProgressBar } from '@/components/student/StudentUi';
import { dueLabel, formatDate, studentApi, userTimeZone } from '@/lib/student';

const FILTERS = [
  { id: 'todo', label: 'To do', states: ['not_started', 'in_progress', 'overdue'] },
  { id: 'submitted', label: 'Submitted', states: ['submitted'] },
  { id: 'reviewed', label: 'Reviewed', states: ['reviewed'] },
  { id: 'all', label: 'All', states: null },
];

export default function StudentAssignments({ user }) {
  const timeZone = userTimeZone(user);
  const router = useRouter();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('todo');

  useEffect(() => {
    studentApi.assignments().then(setItems).catch((loadError) => setError(loadError.message));
  }, []);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((item) => [
    item.id,
    (items ?? []).filter((entry) => !item.states || item.states.includes(entry.state)).length,
  ])), [items]);

  const states = FILTERS.find((item) => item.id === filter)?.states;
  const visible = (items ?? [])
    .filter((item) => !states || states.includes(item.state))
    .sort((a, b) => {
      // Overdue first, then by due date (no date last), then newest.
      const rank = (state) => (state === 'overdue' ? 0 : 1);
      if (rank(a.state) !== rank(b.state)) return rank(a.state) - rank(b.state);
      const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
      const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
      if (filter === 'todo' && aDue !== bDue) return aDue - bDue;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  return (
    <div className="flow-st-page">
      <PageHeader title="Assignments" subtitle="Work your teachers gave you, with due dates and feedback." />
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!items && !error && <LoadingBlock />}

      {items && items.length === 0 && (
        <EmptyState icon="fa-list-check" title="No assignments yet">
          When a teacher gives your class an assignment, it will appear here with its due date.
        </EmptyState>
      )}

      {items && items.length > 0 && (
        <>
          <div className="flow-mb-chips mb-3" role="tablist" aria-label="Filter assignments">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`flow-mb-chip ${filter === item.id ? 'active' : ''}`}
                onClick={() => setFilter(item.id)}
              >
                {item.label} · {counts[item.id]}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="flow-card p-4 text-secondary small">
              {filter === 'todo' ? 'Nothing to do right now. Well done!' : 'Nothing here yet.'}
            </div>
          ) : (
            <div className="flow-card">
              <div className="table-responsive">
                <table className="table align-middle mb-0 flow-table-even flow-table-stack flow-st-table flow-st-assign-table">
                  <thead>
                    <tr>
                      <th className="flow-st-col-main">Assignment</th>
                      <th>Class</th>
                      <th>Teacher</th>
                      <th>Given</th>
                      <th>Due</th>
                      <th>Status</th>
                      <th>Progress</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => (
                      <tr key={item.id} className="flow-st-click-row" onClick={() => router.push(`/student/assignments/${item.id}`)}>
                        <td data-label="Assignment">
                          <Link href={`/student/assignments/${item.id}`} className="fw-semibold text-decoration-none" onClick={(event) => event.stopPropagation()}>
                            {item.title}
                          </Link>
                          <div className="text-secondary small">
                            {item.sectionTitle && (
                              <span className="flow-homework-tag me-1"><i className="fa-solid fa-house-laptop me-1" aria-hidden="true"></i>{item.sectionTitle}</span>
                            )}
                            {item.material && item.material.title !== item.title ? item.material.title : ''}
                          </div>
                        </td>
                        <td data-label="Class">{item.className}</td>
                        <td data-label="Teacher">{item.teacherName}</td>
                        <td data-label="Given">{formatDate(item.createdAt, timeZone)}</td>
                        <td data-label="Due" className={item.state === 'overdue' ? 'text-danger fw-semibold' : ''}>
                          {item.dueAt ? dueLabel(item.dueAt, timeZone).replace(/^Due /, '') : '—'}
                        </td>
                        <td data-label="Status"><AssignmentStatus state={item.state} late={item.late} /></td>
                        <td data-label="Progress" className="flow-st-progress-cell">
                          <div className="d-flex align-items-center gap-2">
                            <ProgressBar value={item.attempt?.progress ?? 0} size="sm" />
                            <span className="small text-secondary">{item.attempt?.progress ?? 0}%</span>
                          </div>
                        </td>
                        <td data-label="Result">
                          {item.state === 'reviewed' ? (
                            <span className="fw-semibold">
                              {[item.attempt?.grade, item.attempt?.finalScore !== null && item.attempt?.finalScore !== undefined ? `${item.attempt.finalScore}%` : null].filter(Boolean).join(' · ') || '—'}
                            </span>
                          ) : item.attempt?.scorePercent !== null && item.attempt?.scorePercent !== undefined && item.state === 'submitted' ? (
                            <span className="text-secondary small">Auto {item.attempt.scorePercent}%</span>
                          ) : '—'}
                          {item.state === 'reviewed' && item.attempt?.feedback && (
                            <div className="text-secondary small text-truncate flow-st-feedback-preview" title={item.attempt.feedback}>
                              <i className="fa-solid fa-comment-dots me-1" aria-hidden="true"></i>{item.attempt.feedback}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
