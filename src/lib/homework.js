// Homework assignments: shared labels and formatting for the teacher's screens.
// Labels are i18n keys; helpers take `t` (English when it is left out).
import { defaultT } from '@/lib/i18n/messages';
import { intlLocale } from '@/lib/i18n/config';

export const SHOW_ANSWERS = [
  { value: 'after_submit', label: 'hw.show.afterSubmit' },
  { value: 'after_review', label: 'hw.show.afterReview' },
  { value: 'never', label: 'hw.show.never' },
];

export const DEFAULT_HOMEWORK_SETTINGS = { allowRetry: false, maxAttempts: 1, showAnswers: 'after_submit' };

export const REVIEW_STATES = {
  not_submitted: { label: 'hw.review.notSubmitted', tone: 'neutral' },
  needs_review: { label: 'hw.review.needsReview', tone: 'warning' },
  partly_reviewed: { label: 'hw.review.partly', tone: 'info' },
  reviewed: { label: 'hw.review.reviewed', tone: 'success' },
};

function stamp(value, t) {
  return new Intl.DateTimeFormat(intlLocale(t.locale), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function formatDue(value, t = defaultT) {
  if (!value) return t('hw.noDeadline');
  return stamp(value, t);
}

export function formatStamp(value, t = defaultT) {
  if (!value) return '—';
  return stamp(value, t);
}

/** datetime-local value in the browser's time zone. */
export function toLocalInput(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function formatDuration(seconds, t = defaultT) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return total ? t('hw.sec', { n: total }) : '—';
  const minutes = Math.round(total / 60);
  if (minutes < 60) return t('common.minutes', { n: minutes });
  return t('hw.hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 });
}

export function attemptsLabel(settings, t = defaultT) {
  if (!settings?.allowRetry) return t('hw.oneAttempt');
  return settings.maxAttempts > 0 ? t('hw.upTo', { n: settings.maxAttempts }) : t('hw.unlimited');
}

export function showAnswersLabel(value, t = defaultT) {
  return t(SHOW_ANSWERS.find((item) => item.value === value)?.label ?? SHOW_ANSWERS[0].label);
}
