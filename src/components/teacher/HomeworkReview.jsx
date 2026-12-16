'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/Avatar';
import LessonPlayer, { LessonAttemptContext } from '@/components/LessonPlayer';
import { AssignmentStatus, LoadingBlock, StatusPill } from '@/components/student/StudentUi';
import { apiRequest, postJson } from '@/lib/client-api';
import { formatDue, formatDuration, formatStamp } from '@/lib/homework';
import { useI18n } from '@/components/I18nProvider';

const MANUAL = new Set(['writing', 'speaking']);
const noop = () => {};

function resultLabel(result, t) {
  if (!result) return null;
  if (MANUAL.has(result.type)) {
    return result.state === 'skipped'
      ? { tone: 'neutral', text: t('hw.skipped') }
      : { tone: 'warning', text: t('hw.checkedByYou') };
  }
  if (result.state === 'skipped') return { tone: 'neutral', text: t('hw.skipped') };
  if (!result.auto) return { tone: 'info', text: result.state === 'viewed' ? t('hw.viewed') : t('common.done') };
  const tone = result.correct === result.items ? 'success' : result.correct > 0 ? 'warning' : 'danger';
  const partial = result.answered < result.items ? ` · ${t('hw.notAnswered', { n: result.items - result.answered })}` : '';
  return { tone, text: `${t('hw.correctOf', { correct: result.correct, total: result.items })}${partial}` };
}

/** Teacher's block under each exercise: auto result, time, and the score/comment form. */
function ReviewBox({ result, answeredAt, value, onChange, editable }) {
  const { t } = useI18n();
  const label = resultLabel(result, t);
  const manual = MANUAL.has(result?.type);
  return (
    <div className="flow-hw-review-box mt-3">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        {label && <StatusPill tone={label.tone}>{label.text}</StatusPill>}
        {answeredAt && <span className="small text-secondary">{t('hw.lastAnswer', { time: formatStamp(answeredAt, t) })}</span>}
      </div>
      {editable ? (
        <div className="flow-hw-review-fields">
          {manual && (
            <label className="flow-hw-score">
              <span className="small fw-semibold">{t('hw.score')}</span>
              <span className="input-group input-group-sm">
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="form-control"
                  value={value?.score ?? ''}
                  onChange={(event) => onChange({ ...value, score: event.target.value === '' ? null : Number(event.target.value) })}
                  aria-label={t('hw.scoreAria')}
                />
                <span className="input-group-text">%</span>
              </span>
            </label>
          )}
          <label className="flex-grow-1">
            <span className="small fw-semibold">{manual ? t('hw.comment') : t('hw.commentOptional')}</span>
            <textarea
              className="form-control form-control-sm"
              rows={2}
              value={value?.comment ?? ''}
              onChange={(event) => onChange({ ...value, comment: event.target.value })}
              placeholder={t('hw.commentPh')}
            />
          </label>
        </div>
      ) : (
        (value?.comment || (value?.score !== null && value?.score !== undefined)) && (
          <div className="small">
            {value?.score !== null && value?.score !== undefined && <span className="fw-semibold me-2">{value.score}%</span>}
            {value?.comment}
          </div>
        )
      )}
    </div>
  );
}

/** Teacher: one student's homework with every answer, auto results and the manual assessment. */
export default function HomeworkReview({ assignmentId, attemptId }) {
  const { t } = useI18n();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reviews, setReviews] = useState({});
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');

  const apply = useCallback((value) => {
    setData(value);
    setReviews(value.attempt?.manualReviews ?? {});
    setGrade(value.attempt?.grade ?? '');
    setFeedback(value.attempt?.feedback ?? '');
  }, []);

  useEffect(() => {
    setData(null);
    apiRequest(`/api/assignments/${assignmentId}/submissions/${attemptId}`)
      .then(apply)
      .catch((loadError) => setError(loadError.message));
  }, [assignmentId, attemptId, apply]);

  const resultById = useMemo(() => new Map((data?.exercises ?? []).map((item) => [item.id, item])), [data]);
  const status = data?.attempt?.status;
  const editable = status === 'submitted' || status === 'reviewed';
  const pendingNow = (data?.exercises ?? []).filter((item) => {
    if (!MANUAL.has(item.type) || item.state === 'skipped') return false;
    const score = reviews[item.id]?.score;
    return score === null || score === undefined || score === '';
  }).length;

  const context = useMemo(() => ({
    answers: data?.attempt?.answers ?? {},
    update: noop,
    locked: true,
    showFeedback: true,
    gradeAll: true,
    renderExerciseExtra: (exercise) => (
      <ReviewBox
        result={resultById.get(String(exercise.id))}
        answeredAt={data?.attempt?.answerTimes?.[exercise.id]}
        value={reviews[exercise.id]}
        editable={editable}
        onChange={(next) => {
          setReviews((current) => ({ ...current, [exercise.id]: next }));
          setNotice('');
        }}
      />
    ),
  }), [data, resultById, reviews, editable]);

  async function save(complete) {
    setBusy(complete ? 'complete' : 'draft');
    setError('');
    setNotice('');
    try {
      const value = await postJson(`/api/assignments/${assignmentId}/submissions/${attemptId}/review`, {
        grade,
        feedback,
        reviews,
        complete,
      });
      apply(value);
      setNotice(complete ? t('hw.markedReviewed') : t('hw.draftSaved'));
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy('');
    }
  }

  async function giveBack() {
    setBusy('return');
    setError('');
    try {
      apply(await postJson(`/api/assignments/${assignmentId}/submissions/${attemptId}/return`, {}));
      setNotice(t('hw.returned'));
    } catch (returnError) {
      setError(returnError.message);
    } finally {
      setBusy('');
    }
  }

  const back = (
    <Link href={`/teacher/assignments/${assignmentId}`} className="btn btn-link px-0 mb-2">
      <i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>{t('hw.progressTitle')}
    </Link>
  );

  if (error && !data) return <div>{back}<div className="alert alert-danger">{error}</div></div>;
  if (!data) return <LoadingBlock />;

  const { attempt, student, assignment } = data;
  const doneCount = data.exercises.filter((item) => item.state === 'done' || item.state === 'viewed').length;

  return (
    <div className="flow-hw-review">
      {back}
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <Avatar userId={student.id} name={student.name} photo={student.avatarUrl} className="flow-st-avatar" />
        <div className="flow-min-0">
          <h1 className="h4 mb-1">{student.name}</h1>
          <div className="text-secondary small">
            <span className="flow-homework-tag me-2"><i className="fa-solid fa-house-laptop" aria-hidden="true"></i>{assignment.sectionTitle || t('hw.homework')}</span>
            {assignment.title} · {t('hw.due', { date: formatDue(assignment.dueAt, t) })}
          </div>
        </div>
        <div className="ms-md-auto d-flex flex-wrap align-items-center gap-2">
          <AssignmentStatus state={data.state} late={data.late} />
          {data.attempts.length > 1 && (
            <select
              className="form-select form-select-sm w-auto"
              value={attemptId}
              onChange={(event) => router.push(`/teacher/assignments/${assignmentId}/review/${event.target.value}`)}
              aria-label={t('hw.attempt')}
            >
              {data.attempts.map((item) => (
                <option key={item.id} value={item.id}>{t('hw.attemptN', { n: item.number })}{item.status === 'in_progress' ? ` (${t('hw.inProgressLower')})` : ''}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="flow-hw-tiles mb-3">
        <div className="flow-card flow-hw-tile primary">
          <i className="fa-solid fa-list-check" aria-hidden="true"></i>
          <span className="flow-hw-tile-value">{doneCount}/{data.exercises.length}</span>
          <span className="flow-hw-tile-label">{t('hw.exercisesDone')}</span>
        </div>
        <div className="flow-card flow-hw-tile info">
          <i className="fa-solid fa-check-double" aria-hidden="true"></i>
          <span className="flow-hw-tile-value">{attempt.total ? `${attempt.correct}/${attempt.total}` : '—'}</span>
          <span className="flow-hw-tile-label">{t('hw.correctAuto')}</span>
        </div>
        <div className="flow-card flow-hw-tile success">
          <i className="fa-solid fa-star" aria-hidden="true"></i>
          <span className="flow-hw-tile-value">{status === 'reviewed' && attempt.finalScore !== null ? `${attempt.finalScore}%` : data.previewScore !== null && data.previewScore !== undefined ? `${data.previewScore}%` : '—'}</span>
          <span className="flow-hw-tile-label">{status === 'reviewed' ? t('hw.result') : t('hw.resultSoFar')}</span>
        </div>
        <div className="flow-card flow-hw-tile neutral">
          <i className="fa-solid fa-clock" aria-hidden="true"></i>
          <span className="flow-hw-tile-value">{formatDuration(attempt.activeSeconds, t)}</span>
          <span className="flow-hw-tile-label">{t('hw.timeSpent')}</span>
        </div>
        <div className="flow-card flow-hw-tile neutral">
          <i className="fa-solid fa-calendar-check" aria-hidden="true"></i>
          <span className="flow-hw-tile-value small">{formatStamp(attempt.completedAt, t)}</span>
          <span className="flow-hw-tile-label">{t('hw.submittedStarted', { time: formatStamp(attempt.startedAt, t) })}</span>
        </div>
      </div>

      {!editable && (
        <div className="alert alert-info py-2 small">
          <i className="fa-solid fa-pen me-2" aria-hidden="true"></i>
          {t('hw.stillWorking', { time: formatStamp(attempt.lastActivityAt, t) })}
        </div>
      )}

      <LessonAttemptContext.Provider value={context}>
        <LessonPlayer key={attempt.id} material={data.material} visitedIds={attempt.visited} />
      </LessonAttemptContext.Provider>

      {editable && (
        <div className="flow-card p-3 mt-3 flow-hw-review-final">
          <h2 className="h6 mb-3">{t('hw.overall')}</h2>
          <div className="row g-3">
            <div className="col-sm-3">
              <label className="form-label small fw-semibold" htmlFor="hw-grade">{t('hw.grade')}</label>
              <input id="hw-grade" className="form-control" value={grade} maxLength={40} onChange={(event) => setGrade(event.target.value)} placeholder={t('hw.gradePh')} />
            </div>
            <div className="col-sm-9">
              <label className="form-label small fw-semibold" htmlFor="hw-feedback">{t('hw.feedback')}</label>
              <textarea id="hw-feedback" className="form-control" rows={3} value={feedback} onChange={(event) => setFeedback(event.target.value)} />
            </div>
          </div>
          {pendingNow > 0 && (
            <div className="small text-warning-emphasis mt-3">
              <i className="fa-solid fa-pen-to-square me-2" aria-hidden="true"></i>
              {t('hw.pendingScores', { count: pendingNow })}
            </div>
          )}
          {error && <div className="alert alert-danger py-2 small mt-3 mb-0">{error}</div>}
          {notice && <div className="alert alert-success py-2 small mt-3 mb-0">{notice}</div>}
          <div className="d-flex flex-wrap gap-2 mt-3">
            <button type="button" className="btn btn-primary" disabled={Boolean(busy) || pendingNow > 0} onClick={() => save(true)}>
              {busy === 'complete' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
              {status === 'reviewed' ? t('hw.saveReview') : t('hw.markReviewed')}
            </button>
            <button type="button" className="btn btn-outline-primary" disabled={Boolean(busy)} onClick={() => save(false)}>
              {busy === 'draft' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
              {t('hw.saveDraft')}
            </button>
            <button type="button" className="btn btn-outline-secondary ms-sm-auto" disabled={Boolean(busy)} onClick={giveBack}>
              <i className="fa-solid fa-rotate-left me-2" aria-hidden="true"></i>{t('hw.returnToStudent')}
            </button>
          </div>
        </div>
      )}
      {!editable && error && <div className="alert alert-danger py-2 small mt-3">{error}</div>}
    </div>
  );
}
