'use client';

import MaterialCard from '@/components/materials/MaterialCard';
import { ProgressBar } from '@/components/student/StudentUi';
import { lessonState } from '@/lib/student';

const KIND_ICONS = { lesson: 'fa-graduation-cap', text: 'fa-file-lines', link: 'fa-link', file: 'fa-paperclip', embed: 'fa-play' };

/** A material as the student sees it: the existing book-cover card with progress. */
export default function LessonCard({ item }) {
  const state = lessonState(item.attempt);
  const progress = item.attempt?.progress ?? 0;
  const status = state === 'completed'
    ? { text: 'Completed', tone: 'published' }
    : state === 'in_progress'
      ? { text: 'In progress', tone: 'edited' }
      : null;
  const meta = (
    <span>
      <i className={`fa-solid ${KIND_ICONS[item.kind] ?? 'fa-file'} me-1`} aria-hidden="true"></i>
      {item.kind === 'lesson'
        ? `${item.exerciseCount ?? 0} exercise${item.exerciseCount === 1 ? '' : 's'}`
        : item.type}
    </span>
  );
  const footer = item.kind === 'lesson' ? (
    <div className="d-flex align-items-center gap-2">
      <div className="flex-grow-1"><ProgressBar value={progress} size="sm" tone={state === 'completed' ? 'success' : 'primary'} /></div>
      <span className="small text-secondary flow-st-progress-label">
        {state === 'completed' && item.attempt?.scorePercent !== null && item.attempt?.scorePercent !== undefined
          ? `${item.attempt.scorePercent}%`
          : `${progress}%`}
      </span>
    </div>
  ) : null;
  return <MaterialCard item={item} href={`/student/lessons/${item.id}`} status={status} meta={meta} footer={footer} />;
}
