// Homework assignments: shared labels and formatting for the teacher's screens.

export const SHOW_ANSWERS = [
  { value: 'after_submit', label: 'After the student submits' },
  { value: 'after_review', label: 'After I review the work' },
  { value: 'never', label: 'Never' },
];

export const DEFAULT_HOMEWORK_SETTINGS = { allowRetry: false, maxAttempts: 1, showAnswers: 'after_submit' };

export const REVIEW_STATES = {
  not_submitted: { label: 'Not submitted', tone: 'neutral' },
  needs_review: { label: 'Needs review', tone: 'warning' },
  partly_reviewed: { label: 'Partly reviewed', tone: 'info' },
  reviewed: { label: 'Reviewed', tone: 'success' },
};

export function formatDue(value) {
  if (!value) return 'No deadline';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function formatStamp(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

/** datetime-local value in the browser's time zone. */
export function toLocalInput(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return total ? `${total} sec` : '—';
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function attemptsLabel(settings) {
  if (!settings?.allowRetry) return 'One attempt';
  return settings.maxAttempts > 0 ? `Up to ${settings.maxAttempts} attempts` : 'Unlimited attempts';
}

export function showAnswersLabel(value) {
  return SHOW_ANSWERS.find((item) => item.value === value)?.label ?? SHOW_ANSWERS[0].label;
}
