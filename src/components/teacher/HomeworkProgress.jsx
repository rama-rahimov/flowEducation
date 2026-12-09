'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/Avatar';
import ModalShell from '@/components/ModalShell';
import AssignHomeworkModal from '@/components/teacher/AssignHomeworkModal';
import { AssignmentStatus, EmptyState, LoadingBlock, PageHeader, ProgressBar, StatusPill } from '@/components/student/StudentUi';
import { apiRequest } from '@/lib/client-api';
import { REVIEW_STATES, attemptsLabel, formatDue, formatDuration, formatStamp, showAnswersLabel } from '@/lib/homework';

const TILES = [
  { id: 'total', label: 'Total', icon: 'fa-users', tone: 'primary' },
  { id: 'submitted', label: 'Submitted', icon: 'fa-paper-plane', tone: 'info' },
  { id: 'inProgress', label: 'In progress', icon: 'fa-pen', tone: 'info' },
  { id: 'notStarted', label: 'Not started', icon: 'fa-hourglass-start', tone: 'neutral' },
  { id: 'overdue', label: 'Overdue', icon: 'fa-triangle-exclamation', tone: 'danger' },
  { id: 'reviewed', label: 'Reviewed', icon: 'fa-circle-check', tone: 'success' },
];

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'review', label: 'To review' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'not_started', label: 'Not started' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'reviewed', label: 'Reviewed' },
];

function matches(row, filter) {
  if (filter === 'all') return true;
  if (filter === 'review') return row.review === 'needs_review' || row.review === 'partly_reviewed';
  return row.state === filter;
}

function ResultCell({ row }) {
  if (!row.attemptId) return <span className="text-secondary">—</span>;
  const parts = [];
  if (row.total > 0) parts.push(`${row.correct}/${row.total} correct`);
  return (
    <div className="small">
      {row.finalScore !== null && row.finalScore !== undefined ? (
        <div className="fw-semibold">{row.grade ? `${row.grade} · ` : ''}{row.finalScore}%</div>
      ) : row.scorePercent !== null && row.scorePercent !== undefined ? (
        <div className="fw-semibold">{row.scorePercent}% <span className="text-secondary fw-normal">auto</span></div>
      ) : null}
      {parts.length > 0 && <div className="text-secondary">{parts.join(' · ')}</div>}
    </div>
  );
}

/** Teacher: one homework, every student's progress, with links to their work. */
export default function HomeworkProgress({ assignmentId }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    apiRequest(`/api/assignments/${assignmentId}`)
      .then((value) => {
        setData(value);
        setError('');
      })
      .catch((loadError) => setError(loadError.message));
  }, [assignmentId]);

  useEffect(() => {
    load();
    // Keep the numbers fresh while students work.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const searched = rows.filter((row) => {
    const text = query.trim().toLowerCase();
    return !text || String(row.student?.name ?? '').toLowerCase().includes(text);
  });
  const visible = searched.filter((row) => matches(row, filter));

  async function remove() {
    try {
      await apiRequest(`/api/assignments/${assignmentId}`, { method: 'DELETE' });
      router.push('/teacher/assignments');
    } catch (removeError) {
      setError(removeError.message);
      setConfirmDelete(false);
    }
  }

  if (error && !data) {
    return (
      <div>
        <Link href="/teacher/assignments" className="btn btn-link px-0 mb-2"><i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>Assignments</Link>
        <div className="alert alert-danger">{error}</div>
      </div>
    );
  }
  if (!data) return <LoadingBlock />;

  const settings = data.settings ?? {};

  return (
    <div className="flow-hw-progress">
      <Link href="/teacher/assignments" className="btn btn-link px-0 mb-2"><i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>Assignments</Link>
      <PageHeader
        title={data.title}
        subtitle={(
          <>
            <span className="flow-homework-tag me-2"><i className="fa-solid fa-house-laptop" aria-hidden="true"></i>{data.sectionTitle || 'Homework'}</span>
            {data.material?.title && <>{data.material.title} · </>}
            {data.className}{data.audience === 'students' ? ' · chosen students' : ''}
          </>
        )}
        actions={(
          <>
            <button type="button" className="btn btn-outline-primary" onClick={() => setEditing(true)}>
              <i className="fa-solid fa-pen me-2" aria-hidden="true"></i>Edit
            </button>
            <button type="button" className="btn btn-outline-danger" onClick={() => setConfirmDelete(true)}>
              <i className="fa-solid fa-trash me-2" aria-hidden="true"></i>Delete
            </button>
          </>
        )}
      />

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}

      <div className="flow-card p-3 mb-3 flow-hw-facts">
        <div><span className="text-secondary small d-block">Given</span>{formatStamp(data.createdAt)}</div>
        <div><span className="text-secondary small d-block">Deadline</span>{formatDue(data.dueAt)}</div>
        <div><span className="text-secondary small d-block">Attempts</span>{attemptsLabel(settings)}</div>
        <div><span className="text-secondary small d-block">Correct answers shown</span>{showAnswersLabel(settings.showAnswers)}</div>
        {data.instructions && (
          <div className="flow-hw-facts-wide"><span className="text-secondary small d-block">Instructions</span><span style={{ whiteSpace: 'pre-wrap' }}>{data.instructions}</span></div>
        )}
        {data.materialChanged && (
          <div className="flow-hw-facts-wide small text-secondary">
            <i className="fa-solid fa-circle-info me-2" aria-hidden="true"></i>
            The material was edited after this homework was given. Students keep the version they got.
          </div>
        )}
      </div>

      <div className="flow-hw-tiles mb-3">
        {TILES.map((tile) => (
          <div key={tile.id} className={`flow-card flow-hw-tile ${tile.tone}`}>
            <i className={`fa-solid ${tile.icon}`} aria-hidden="true"></i>
            <span className="flow-hw-tile-value">{data.stats?.[tile.id] ?? 0}</span>
            <span className="flow-hw-tile-label">{tile.label}</span>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="fa-users" title="No students yet">Students who join the class will get this homework.</EmptyState>
      ) : (
        <>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <div className="flow-mb-chips" role="tablist" aria-label="Filter students">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.id}
                  className={`flow-mb-chip ${filter === item.id ? 'active' : ''}`}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label} · {searched.filter((row) => matches(row, item.id)).length}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="form-control form-control-sm flow-st-search ms-md-auto"
              placeholder="Search students"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search students"
            />
          </div>

          <div className="flow-card p-0 overflow-hidden">
            <div className="table-responsive">
              <table className="table align-middle mb-0 flow-table-stack flow-hw-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Result</th>
                    <th>Started</th>
                    <th>Last activity</th>
                    <th>Submitted</th>
                    <th>Time</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const review = REVIEW_STATES[row.review] ?? REVIEW_STATES.not_submitted;
                    return (
                      <tr key={row.student.id}>
                        <td data-label="Student">
                          <div className="d-flex align-items-center gap-2 flow-min-0">
                            <Avatar userId={row.student.id} name={row.student.name} photo={row.student.avatarUrl} className="flow-st-avatar-sm" />
                            <span className="fw-semibold text-truncate">{row.student.name}</span>
                          </div>
                        </td>
                        <td data-label="Status">
                          <div className="d-flex flex-column align-items-start gap-1">
                            <AssignmentStatus state={row.state} late={row.late} />
                            {row.review !== 'not_submitted' && row.state !== 'reviewed' && (
                              <StatusPill tone={review.tone}>{review.label}{row.pendingManual ? ` · ${row.pendingManual} to score` : ''}</StatusPill>
                            )}
                          </div>
                        </td>
                        <td data-label="Progress" className="flow-st-progress-cell">
                          <ProgressBar value={row.progress} size="sm" tone={row.progress >= 100 ? 'success' : 'primary'} />
                          <div className="small text-secondary mt-1">{row.progress}% · {row.exercisesDone}/{row.exercisesTotal} exercises</div>
                        </td>
                        <td data-label="Result"><ResultCell row={row} /></td>
                        <td data-label="Started" className="small">{formatStamp(row.startedAt)}</td>
                        <td data-label="Last activity" className="small">{row.attemptId ? formatStamp(row.lastActivityAt) : '—'}</td>
                        <td data-label="Submitted" className="small">{formatStamp(row.submittedAt)}</td>
                        <td data-label="Time" className="small">
                          {formatDuration(row.activeSeconds)}
                          {row.attemptCount > 1 && <div className="text-secondary">Attempt {row.attemptCount}</div>}
                        </td>
                        <td className="text-end">
                          {row.attemptId ? (
                            <Link
                              href={`/teacher/assignments/${assignmentId}/review/${row.attemptId}`}
                              className={`btn btn-sm ${row.review === 'needs_review' || row.review === 'partly_reviewed' ? 'btn-primary' : 'btn-outline-primary'}`}
                            >
                              {row.review === 'needs_review' || row.review === 'partly_reviewed' ? 'Review' : 'Open work'}
                            </Link>
                          ) : (
                            <span className="small text-secondary">Not started</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {visible.length === 0 && (
                    <tr><td colSpan={9} className="text-secondary small p-4">No students match.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {editing && (
        <AssignHomeworkModal
          material={data.material}
          initial={data}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            if (saved) setData(saved);
            else load();
            setNotice('Homework updated.');
          }}
        />
      )}
      {confirmDelete && (
        <ModalShell title="Delete this homework?" onClose={() => setConfirmDelete(false)}>
          <div className="p-4">
          <p className="mb-3">Students lose it from their Assignments, and their answers and results are deleted too.</p>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={remove}>Delete</button>
          </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
