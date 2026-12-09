'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LessonPlayer, { LessonAttemptContext } from '@/components/LessonPlayer';
import ModalShell from '@/components/ModalShell';
import { ProgressBar, StatusPill } from '@/components/student/StudentUi';
import { formatDateTime, studentApi } from '@/lib/student';

const SAVE_DELAY = 700;

/** Text, link and file materials: shown as they are. */
export function SimpleMaterialView({ material }) {
  if (material.kind === 'link') {
    return (
      <div className="flow-card p-4">
        <div className="flow-mb-eyebrow mb-2">Link</div>
        <a href={material.content} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
          <i className="fa-solid fa-arrow-up-right-from-square me-2" aria-hidden="true"></i>
          Open link
        </a>
        <div className="text-secondary small mt-2 text-break">{material.content}</div>
      </div>
    );
  }
  if (material.kind === 'file') {
    const isImage = String(material.content ?? '').startsWith('data:image/');
    return (
      <div className="flow-card p-4">
        <div className="flow-mb-eyebrow mb-2">File</div>
        {isImage && <img src={material.content} alt="" className="img-fluid rounded-3 mb-3" />}
        <a href={material.content} download={material.fileName || material.title} className="btn btn-primary">
          <i className="fa-solid fa-download me-2" aria-hidden="true"></i>
          Download {material.fileName || 'file'}
        </a>
      </div>
    );
  }
  return (
    <div className="flow-card p-4">
      <div className="flow-reading-text flow-st-text-material">{material.content}</div>
    </div>
  );
}

function ResultCard({ attempt, mode, onRestart, busy, timeZone, reveal = true, retry }) {
  const reviewed = attempt.status === 'reviewed';
  // Homework: the auto-checked score is shown when the teacher's settings allow answers to be seen.
  const hasScore = attempt.scorePercent !== null && attempt.scorePercent !== undefined && (mode !== 'assignment' || reveal || reviewed);
  const final = reviewed && attempt.finalScore !== null && attempt.finalScore !== undefined ? attempt.finalScore : null;
  const title = mode === 'assignment'
    ? reviewed ? 'Your teacher reviewed this assignment' : 'Submitted for review'
    : 'Lesson completed';
  return (
    <section className={`flow-card p-4 mb-3 flow-st-result ${reviewed ? 'reviewed' : ''}`}>
      <div className="d-flex flex-wrap align-items-center gap-4">
        <div className="flow-st-result-score">
          <span className="flow-st-result-value">{reviewed && attempt.grade ? attempt.grade : final !== null ? `${final}%` : hasScore ? `${attempt.scorePercent}%` : '—'}</span>
          <span className="flow-st-result-label">{reviewed && attempt.grade ? 'Grade' : final !== null ? 'Result' : 'Score'}</span>
        </div>
        <div className="flex-grow-1 flow-min-0">
          <h2 className="h5 mb-1">{title}</h2>
          <div className="text-secondary small">
            {hasScore
              ? `${attempt.correct} of ${attempt.total} auto-checked answers correct`
              : mode === 'assignment' ? 'Answers are checked by your teacher.' : 'This work has no auto-checked questions.'}
            {attempt.attemptNumber > 1 ? ` · Attempt ${attempt.attemptNumber}` : ''}
            {attempt.completedAt ? ` · ${mode === 'assignment' ? 'Submitted' : 'Finished'} ${formatDateTime(attempt.completedAt, timeZone)}` : ''}
          </div>
          {reviewed && final !== null && attempt.grade && <div className="text-secondary small">Result: {final}%</div>}
        </div>
        {retry && (
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={retry.onClick} disabled={busy}>
            <i className="fa-solid fa-rotate-right me-1" aria-hidden="true"></i>
            {retry.label}
          </button>
        )}
        {mode === 'lesson' && onRestart && (
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={onRestart} disabled={busy}>
            <i className="fa-solid fa-rotate-right me-1" aria-hidden="true"></i>
            Practise again
          </button>
        )}
      </div>
      {reviewed && attempt.feedback && (
        <div className="flow-st-feedback mt-3">
          <div className="fw-semibold small mb-1"><i className="fa-solid fa-comment-dots me-2" aria-hidden="true"></i>Teacher&apos;s comment</div>
          <div className="small">{attempt.feedback}</div>
        </div>
      )}
      {mode === 'assignment' && !reviewed && (
        <div className="text-secondary small mt-3">
          <i className="fa-solid fa-hourglass-half me-2" aria-hidden="true"></i>
          Your answers are locked. You will see the result and comments here when your teacher has checked them.
        </div>
      )}
      {mode === 'assignment' && !reveal && (
        <div className="text-secondary small mt-2">
          <i className="fa-solid fa-eye-slash me-2" aria-hidden="true"></i>
          Correct answers are hidden for this assignment.
        </div>
      )}
    </section>
  );
}

function ExerciseNote({ review }) {
  if (!review) return null;
  const hasScore = review.score !== null && review.score !== undefined;
  return (
    <div className="flow-st-feedback mt-3">
      <div className="fw-semibold small mb-1">
        <i className="fa-solid fa-comment-dots me-2" aria-hidden="true"></i>Teacher
        {hasScore && <span className="ms-2 flow-st-pill success">{review.score}%</span>}
      </div>
      {review.comment && <div className="small">{review.comment}</div>}
    </div>
  );
}

/**
 * Runs a lesson material for the student on the existing LessonPlayer:
 * answers are saved as they are given, progress and results come from the server.
 * mode: 'lesson' (own learning) or 'assignment' (homework submitted for review).
 * Homework: reveal (show right/wrong once submitted), retry ({ label, onClick }).
 */
export default function StudentLessonRunner({ material, initialAttempt, mode = 'lesson', assignmentId, timeZone, onChange, intro, reveal = true, retry }) {
  const [attempt, setAttempt] = useState(initialAttempt);
  const [answers, setAnswers] = useState(initialAttempt?.answers ?? {});
  const [visited, setVisited] = useState(initialAttempt?.visited ?? []);
  const [saveState, setSaveState] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [playerKey, setPlayerKey] = useState(0);
  const pending = useRef(null);
  const timer = useRef(null);
  // Seconds with the work open and visible, sent with the next save.
  const seconds = useRef(0);
  const attemptRef = useRef(attempt);
  attemptRef.current = attempt;

  const locked = !attempt || attempt.status !== 'in_progress';

  // Start (or reopen) the attempt as soon as the page opens.
  useEffect(() => {
    if (initialAttempt) return;
    let active = true;
    const start = mode === 'assignment' ? studentApi.startAssignment(assignmentId) : studentApi.startLesson(material.id);
    start
      .then((created) => {
        if (!active) return;
        setAttempt(created);
        setAnswers(created.answers ?? {});
        setVisited(created.visited ?? []);
        onChange?.(created);
      })
      .catch((startError) => active && setError(startError.message));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const queued = pending.current;
    const current = attemptRef.current;
    if (!queued || !current || current.status !== 'in_progress') return;
    pending.current = null;
    const spent = seconds.current;
    seconds.current = 0;
    const body = spent > 0 ? { ...queued, activeSeconds: spent } : queued;
    setSaveState('saving');
    try {
      const saved = await studentApi.saveAttempt(current.id, body);
      setAttempt((previous) => ({ ...previous, ...saved }));
      onChange?.(saved);
      setSaveState('saved');
      setError('');
    } catch (saveError) {
      // Keep the unsaved change so the next change or finish retries it.
      seconds.current += spent;
      pending.current = { ...queued, ...(pending.current ?? {}) };
      setSaveState('error');
      setError(saveError.message);
    }
  }, [onChange]);

  const queue = useCallback((patch) => {
    pending.current = { ...(pending.current ?? {}), ...patch };
    setSaveState('pending');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  }, [flush]);

  // Time on task (homework): counts while the tab is visible, sent about once a minute.
  useEffect(() => {
    if (mode !== 'assignment') return undefined;
    const tick = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || attemptRef.current?.status !== 'in_progress') return;
      seconds.current += 15;
      if (seconds.current >= 60 && !pending.current) {
        pending.current = {};
        flush();
      }
    }, 15000);
    return () => window.clearInterval(tick);
  }, [mode, flush]);

  // Save what is left when the student leaves the page.
  useEffect(() => {
    function onLeave() {
      const queued = pending.current;
      const current = attemptRef.current;
      if (!queued || !current || current.status !== 'in_progress') return;
      const body = seconds.current > 0 ? { ...queued, activeSeconds: seconds.current } : queued;
      seconds.current = 0;
      try {
        fetch(`/api/student/attempts/${current.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          keepalive: true,
        });
      } catch {
        // Best effort.
      }
    }
    window.addEventListener('pagehide', onLeave);
    return () => {
      window.removeEventListener('pagehide', onLeave);
      onLeave();
      window.clearTimeout(timer.current);
    };
  }, []);

  const update = useCallback((exerciseId, field, value, initial) => {
    if (attemptRef.current?.status !== 'in_progress') return;
    setAnswers((current) => {
      const entry = current[exerciseId] ?? {};
      const before = entry[field] === undefined ? initial : entry[field];
      const nextValue = typeof value === 'function' ? value(before) : value;
      const next = { ...current, [exerciseId]: { ...entry, [field]: nextValue } };
      queue({ answers: next });
      return next;
    });
  }, [queue]);

  const onSectionChange = useCallback((index, sectionId) => {
    if (attemptRef.current?.status !== 'in_progress') return;
    setVisited((current) => {
      const next = current.includes(sectionId) ? current : [...current, sectionId];
      queue({ visited: next, currentSection: index });
      return next;
    });
  }, [queue]);

  const saveWord = useCallback(
    (word) => studentApi.addWord({ ...word, materialId: material.id }),
    [material.id],
  );

  const homework = mode === 'assignment';
  const reviews = attempt?.status === 'reviewed' ? attempt?.manualReviews ?? {} : {};
  const context = useMemo(() => ({
    answers,
    update,
    locked,
    // Homework: answers can be changed until the work is submitted; marks stay hidden until then.
    lockAnswers: !homework,
    showFeedback: homework ? locked && reveal : true,
    gradeAll: homework,
    saveWord,
    writingNote: homework ? 'Saved · sent with your assignment' : 'Answer saved',
    renderExerciseExtra: homework ? (exercise) => <ExerciseNote review={reviews[exercise.id]} /> : undefined,
  }), [answers, update, locked, saveWord, homework, reveal, reviews]);

  async function finishLesson() {
    setBusy(true);
    try {
      await flush();
      const done = await studentApi.completeLesson(attempt.id);
      setAttempt(done);
      onChange?.(done);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (finishError) {
      setError(finishError.message);
    } finally {
      setBusy(false);
    }
  }

  async function restart() {
    setBusy(true);
    try {
      const fresh = await studentApi.restartLesson(attempt.id);
      setAttempt(fresh);
      setAnswers({});
      setVisited([]);
      setPlayerKey((key) => key + 1);
      onChange?.(fresh);
    } catch (restartError) {
      setError(restartError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    try {
      await flush();
      const result = await studentApi.submitAssignment(assignmentId);
      setAttempt(result.attempt);
      setConfirmSubmit(false);
      onChange?.(result.attempt, result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (submitError) {
      setError(submitError.message);
      setConfirmSubmit(false);
    } finally {
      setBusy(false);
    }
  }

  const progress = attempt?.progress ?? 0;
  const footer = attempt && attempt.status === 'in_progress' ? (
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div className="small text-secondary">
        {mode === 'assignment'
          ? 'When you are ready, send your answers to your teacher.'
          : 'Finished? Save your result.'}
      </div>
      {mode === 'assignment' ? (
        <button type="button" className="btn btn-primary" onClick={() => setConfirmSubmit(true)} disabled={busy}>
          <i className="fa-solid fa-paper-plane me-2" aria-hidden="true"></i>
          Submit for review
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={finishLesson} disabled={busy}>
          <i className="fa-solid fa-flag-checkered me-2" aria-hidden="true"></i>
          Finish lesson
        </button>
      )}
    </div>
  ) : null;

  const exerciseTotal = (material.sections ?? []).reduce((sum, section) => sum + (section.exercises?.length ?? 0), 0);

  return (
    <div>
      {intro}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {attempt && attempt.status !== 'in_progress' && (
        <ResultCard attempt={attempt} mode={mode} onRestart={mode === 'lesson' ? restart : null} busy={busy} timeZone={timeZone} reveal={reveal} retry={retry} />
      )}

      {attempt && attempt.status === 'in_progress' && material.kind === 'lesson' && (
        <div className="flow-card px-3 py-2 mb-3 d-flex flex-wrap align-items-center gap-3 flow-st-progress-strip">
          <span className="small fw-semibold">{homework && attempt.attemptNumber > 1 ? `Attempt ${attempt.attemptNumber} · Progress` : 'Progress'}</span>
          <div className="flex-grow-1"><ProgressBar value={progress} label="Lesson progress" /></div>
          <span className="small">{progress}%</span>
          <span className={`flow-mb-save-status small ${saveState}`} aria-live="polite">
            {saveState === 'saving' || saveState === 'pending' ? (
              <><span className="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Saving…</>
            ) : saveState === 'error' ? (
              <span className="text-danger"><i className="fa-solid fa-triangle-exclamation me-1" aria-hidden="true"></i>Not saved</span>
            ) : saveState === 'saved' ? (
              <span className="text-success"><i className="fa-solid fa-check me-1" aria-hidden="true"></i>Saved</span>
            ) : (
              <StatusPill tone="info">{exerciseTotal} exercise{exerciseTotal === 1 ? '' : 's'}</StatusPill>
            )}
          </span>
        </div>
      )}

      {material.kind === 'lesson' ? (
        <LessonAttemptContext.Provider value={context}>
          <LessonPlayer
            key={playerKey}
            material={material}
            initialSection={attempt?.currentSection ?? 0}
            onSectionChange={onSectionChange}
            visitedIds={visited}
            footer={footer}
          />
        </LessonAttemptContext.Provider>
      ) : (
        <SimpleMaterialView material={material} />
      )}

      {confirmSubmit && (
        <ModalShell title="Submit for review?" onClose={() => setConfirmSubmit(false)}>
          <div className="p-4">
            <p className="mb-2">Your answers will be sent to your teacher and locked.</p>
            <div className="d-flex align-items-center gap-3">
              <div className="flex-grow-1"><ProgressBar value={progress} /></div>
              <span className="small fw-semibold">{progress}% done</span>
            </div>
            {progress < 100 && (
              <div className="alert alert-warning py-2 small mt-3 mb-0">
                Some exercises are not finished yet. You can still submit.
              </div>
            )}
          </div>
          <div className="d-flex justify-content-end gap-2 p-4 border-top">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmSubmit(false)}>Keep working</button>
            <button type="button" className="btn btn-primary" onClick={submit} disabled={busy} autoFocus>
              <i className="fa-solid fa-paper-plane me-2" aria-hidden="true"></i>
              Submit
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
