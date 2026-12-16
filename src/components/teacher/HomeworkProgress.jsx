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
import { useI18n } from '@/components/I18nProvider';

const TILES = [
  { id: 'total', label: 'hw.tile.total', icon: 'fa-users', tone: 'primary' },
  { id: 'submitted', label: 'hw.state.submitted', icon: 'fa-paper-plane', tone: 'info' },
  { id: 'inProgress', label: 'hw.state.inProgress', icon: 'fa-pen', tone: 'info' },
  { id: 'notStarted', label: 'hw.state.notStarted', icon: 'fa-hourglass-start', tone: 'neutral' },
  { id: 'overdue', label: 'hw.state.overdue', icon: 'fa-triangle-exclamation', tone: 'danger' },
  { id: 'reviewed', label: 'hw.review.reviewed', icon: 'fa-circle-check', tone: 'success' },
];

const FILTERS = [
  { id: 'all', label: 'common.all' },
  { id: 'review', label: 'hw.toReview' },
  { id: 'submitted', label: 'hw.state.submitted' },
  { id: 'in_progress', label: 'hw.state.inProgress' },
  { id: 'not_started', label: 'hw.state.notStarted' },
  { id: 'overdue', label: 'hw.state.overdue' },
  { id: 'reviewed', label: 'hw.review.reviewed' },
];

function matches(row, filter) {
  if (filter === 'all') return true;
  if (filter === 'review') return row.review === 'needs_review' || row.review === 'partly_reviewed';
  return row.state === filter;
}

function ResultCell({ row }) {
  const { t } = useI18n();
  if (!row.attemptId) return <span className="text-secondary">—</span>;
  const parts = [];
  if (row.total > 0) parts.push(t('hw.correctOf', { correct: row.correct, total: row.total }));
  return (
    <div className="small">
      {row.finalScore !== null && row.finalScore !== undefined ? (
        <div className="fw-semibold">{row.grade ? `${row.grade} · ` : ''}{row.finalScore}%</div>
      ) : row.scorePercent !== null && row.scorePercent !== undefined ? (
        <div className="fw-semibold">{row.scorePercent}% <span className="text-secondary fw-normal">{t('hw.auto')}</span></div>
      ) : null}
      {parts.length > 0 && <div className="text-secondary">{parts.join(' · ')}</div>}
    </div>
  );
}

/** Teacher: one homework, every student's progress, with links to their work. */
export default function HomeworkProgress({ assignmentId }) {
  const { t } = useI18n();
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
        <Link href="/teacher/assignments" className="btn btn-link px-0 mb-2"><i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>{t('nav.assignments')}</Link>
        <div className="alert alert-danger">{error}</div>
      </div>
    );
  }
  if (!data) return <LoadingBlock />;

  const settings = data.settings ?? {};

  return (
    <div className="flow-hw-progress">
      <Link href="/teacher/assignments" className="btn btn-link px-0 mb-2"><i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>{t('nav.assignments')}</Link>
      <PageHeader
        title={data.title}
        subtitle={(
          <>
            <span className="flow-homework-tag me-2"><i className="fa-solid fa-house-laptop" aria-hidden="true"></i>{data.sectionTitle || t('hw.homework')}</span>
            {data.material?.title && <>{data.material.title} · </>}
            {data.className}{data.audience === 'students' ? ` · ${t('hw.chosenStudentsLower')}` : ''}
          </>
        )}
        actions={(
          <>
            <button type="button" className="btn btn-outline-primary" onClick={() => setEditing(true)}>
              <i className="fa-solid fa-pen me-2" aria-hidden="true"></i>{t('common.edit')}
            </button>
            <button type="button" className="btn btn-outline-danger" onClick={() => setConfirmDelete(true)}>
              <i className="fa-solid fa-trash me-2" aria-hidden="true"></i>{t('common.delete')}
            </button>
          </>
        )}
      />

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}

      <div className="flow-card p-3 mb-3 flow-hw-facts">
        <div><span className="text-secondary small d-block">{t('hw.given')}</span>{formatStamp(data.createdAt, t)}</div>
        <div><span className="text-secondary small d-block">{t('hw.deadline')}</span>{formatDue(data.dueAt, t)}</div>
        <div><span className="text-secondary small d-block">{t('hw.attempts')}</span>{attemptsLabel(settings, t)}</div>
        <div><span className="text-secondary small d-block">{t('hw.answersShown')}</span>{showAnswersLabel(settings.showAnswers, t)}</div>
        {data.instructions && (
          <div className="flow-hw-facts-wide"><span className="text-secondary small d-block">{t('hw.instructions')}</span><span style={{ whiteSpace: 'pre-wrap' }}>{data.instructions}</span></div>
        )}
        {data.materialChanged && (
          <div className="flow-hw-facts-wide small text-secondary">
            <i className="fa-solid fa-circle-info me-2" aria-hidden="true"></i>
            {t('hw.materialChanged')}
          </div>
        )}
      </div>

      <div className="flow-hw-tiles mb-3">
        {TILES.map((tile) => (
          <div key={tile.id} className={`flow-card flow-hw-tile ${tile.tone}`}>
            <i className={`fa-solid ${tile.icon}`} aria-hidden="true"></i>
            <span className="flow-hw-tile-value">{data.stats?.[tile.id] ?? 0}</span>
            <span className="flow-hw-tile-label">{t(tile.label)}</span>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="fa-users" title={t('stu.noneTitle')}>{t('hw.joinersGet')}</EmptyState>
      ) : (
        <>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <div className="flow-mb-chips" role="tablist" aria-label={t('hw.filterStudents')}>
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.id}
                  className={`flow-mb-chip ${filter === item.id ? 'active' : ''}`}
                  onClick={() => setFilter(item.id)}
                >
                  {t(item.label)} · {searched.filter((row) => matches(row, item.id)).length}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="form-control form-control-sm flow-st-search ms-md-auto"
              placeholder={t('stu.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t('stu.search')}
            />
          </div>

          <div className="flow-card p-0 overflow-hidden">
            <div className="table-responsive">
              <table className="table align-middle mb-0 flow-table-stack flow-hw-table">
                <thead>
                  <tr>
                    <th>{t('tch.student')}</th>
                    <th>{t('common.status')}</th>
                    <th>{t('common.progress')}</th>
                    <th>{t('hw.result')}</th>
                    <th>{t('hw.started')}</th>
                    <th>{t('hw.lastActivity')}</th>
                    <th>{t('hw.state.submitted')}</th>
                    <th>{t('common.time')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const review = REVIEW_STATES[row.review] ?? REVIEW_STATES.not_submitted;
                    return (
                      <tr key={row.student.id}>
                        <td data-label={t('tch.student')}>
                          <div className="d-flex align-items-center gap-2 flow-min-0">
                            <Avatar userId={row.student.id} name={row.student.name} photo={row.student.avatarUrl} className="flow-st-avatar-sm" />
                            <span className="fw-semibold text-truncate">{row.student.name}</span>
                          </div>
                        </td>
                        <td data-label={t('common.status')}>
                          <div className="d-flex flex-column align-items-start gap-1">
                            <AssignmentStatus state={row.state} late={row.late} />
                            {row.review !== 'not_submitted' && row.state !== 'reviewed' && (
                              <StatusPill tone={review.tone}>{t(review.label)}{row.pendingManual ? ` · ${t('hw.toScore', { n: row.pendingManual })}` : ''}</StatusPill>
                            )}
                          </div>
                        </td>
                        <td data-label={t('common.progress')} className="flow-st-progress-cell">
                          <ProgressBar value={row.progress} size="sm" tone={row.progress >= 100 ? 'success' : 'primary'} />
                          <div className="small text-secondary mt-1">{row.progress}% · {t('hw.exercisesOf', { done: row.exercisesDone, total: row.exercisesTotal })}</div>
                        </td>
                        <td data-label={t('hw.result')}><ResultCell row={row} /></td>
                        <td data-label={t('hw.started')} className="small">{formatStamp(row.startedAt, t)}</td>
                        <td data-label={t('hw.lastActivity')} className="small">{row.attemptId ? formatStamp(row.lastActivityAt, t) : '—'}</td>
                        <td data-label={t('hw.state.submitted')} className="small">{formatStamp(row.submittedAt, t)}</td>
                        <td data-label={t('common.time')} className="small">
                          {formatDuration(row.activeSeconds, t)}
                          {row.attemptCount > 1 && <div className="text-secondary">Attempt {row.attemptCount}</div>}
                        </td>
                        <td className="text-end">
                          {row.attemptId ? (
                            <Link
                              href={`/teacher/assignments/${assignmentId}/review/${row.attemptId}`}
                              className={`btn btn-sm ${row.review === 'needs_review' || row.review === 'partly_reviewed' ? 'btn-primary' : 'btn-outline-primary'}`}
                            >
                              {row.review === 'needs_review' || row.review === 'partly_reviewed' ? t('hw.review') : t('hw.openWork')}
                            </Link>
                          ) : (
                            <span className="small text-secondary">{t('hw.state.notStarted')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {visible.length === 0 && (
                    <tr><td colSpan={9} className="text-secondary small p-4">{t('stu.noMatch')}</td></tr>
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
            setNotice(t('hw.updated'));
          }}
        />
      )}
      {confirmDelete && (
        <ModalShell title={t('hw.deleteTitle')} onClose={() => setConfirmDelete(false)}>
          <div className="p-4">
          <p className="mb-3">{t('hw.deleteText')}</p>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-danger" onClick={remove}>{t('common.delete')}</button>
          </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
