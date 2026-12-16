// Shared helpers for the Student Cabinet pages.

import { apiRequest, patchJson, postJson } from '@/lib/client-api';
import { effectiveTimeZone } from '@/lib/schedule';
import { defaultT } from '@/lib/i18n/messages';
import { intlLocale } from '@/lib/i18n/config';

// `label` is an i18n key: render it with t(meta.label).
export const ASSIGNMENT_STATES = {
  not_started: { label: 'st.state.notStarted', tone: 'neutral', icon: 'fa-circle' },
  in_progress: { label: 'st.state.inProgress', tone: 'info', icon: 'fa-pen' },
  submitted: { label: 'st.state.submitted', tone: 'primary', icon: 'fa-paper-plane' },
  reviewed: { label: 'st.state.reviewed', tone: 'success', icon: 'fa-circle-check' },
  overdue: { label: 'st.state.overdue', tone: 'danger', icon: 'fa-triangle-exclamation' },
};

export function assignmentStateMeta(state) {
  return ASSIGNMENT_STATES[state] ?? ASSIGNMENT_STATES.not_started;
}

export const LESSON_STATES = {
  not_started: { label: 'st.lesson.notStarted', tone: 'neutral' },
  in_progress: { label: 'st.lesson.inProgress', tone: 'info' },
  completed: { label: 'st.lesson.completed', tone: 'success' },
};

export function lessonState(attempt) {
  if (!attempt) return 'not_started';
  if (attempt.status === 'completed') return 'completed';
  return 'in_progress';
}

export function userTimeZone(user) {
  return effectiveTimeZone(user);
}

// Date helpers take the translator last: its `locale` picks the date format
// and its strings give "Today", "Due …" etc. Without one they use English.
function safeFormat(options, value, timeZone, t = defaultT) {
  const locale = intlLocale(t.locale);
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat(locale, options).format(new Date(value));
  }
}

export function formatDate(value, timeZone, t) {
  if (!value) return '';
  return safeFormat({ day: 'numeric', month: 'short', year: 'numeric' }, value, timeZone, t);
}

export function formatDateTime(value, timeZone, t) {
  if (!value) return '';
  return safeFormat({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, value, timeZone, t);
}

export function formatTime(value, timeZone, t) {
  if (!value) return '';
  return safeFormat({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, value, timeZone, t);
}

export function formatWeekday(value, timeZone, style = 'short', t) {
  if (!value) return '';
  return safeFormat({ weekday: style }, value, timeZone, t);
}

function dayKey(value, timeZone) {
  return safeFormat({ year: 'numeric', month: '2-digit', day: '2-digit' }, value, timeZone);
}

/** "Today", "Tomorrow" or "Wed, 10 Dec" in the student's time zone. */
export function formatDayLabel(value, timeZone, t = defaultT) {
  if (!value) return '';
  const now = new Date();
  const key = dayKey(value, timeZone);
  if (key === dayKey(now, timeZone)) return t('common.today');
  if (key === dayKey(new Date(now.getTime() + 86400000), timeZone)) return t('common.tomorrow');
  return safeFormat({ weekday: 'short', day: 'numeric', month: 'short' }, value, timeZone, t);
}

/** "in 3 days", "2 hours ago" */
export function relativeTime(value, t = defaultT) {
  if (!value) return '';
  const diff = new Date(value).getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(t.locale), { numeric: 'auto' });
  const minute = 60000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < hour) return rtf.format(Math.round(diff / minute), 'minute');
  if (abs < day) return rtf.format(Math.round(diff / hour), 'hour');
  if (abs < 30 * day) return rtf.format(Math.round(diff / day), 'day');
  return rtf.format(Math.round(diff / (30 * day)), 'month');
}

/** "Today, 18:00" — the date part of a due label. */
export function dueWhen(dueAt, timeZone, t = defaultT) {
  return `${formatDayLabel(dueAt, timeZone, t)}, ${formatTime(dueAt, timeZone, t)}`;
}

export function dueLabel(dueAt, timeZone, t = defaultT) {
  if (!dueAt) return t('st.noDue');
  return t('st.due', { when: dueWhen(dueAt, timeZone, t) });
}

export function greetingFor(date = new Date(), timeZone, t = defaultT) {
  let hour = date.getHours();
  try {
    hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(date));
  } catch {
    // Keep the browser hour.
  }
  if (hour < 5) return t('st.greet.evening');
  if (hour < 12) return t('st.greet.morning');
  if (hour < 18) return t('st.greet.afternoon');
  return t('st.greet.evening');
}

export function firstNameOf(user, fallback = '') {
  return (
    user?.firstName ||
    String(user?.displayName ?? '').trim().split(/\s+/)[0] ||
    String(user?.name ?? '').trim().split(/\s+/)[0] ||
    fallback
  );
}

// ---------------------------------------------------------------- API

export const studentApi = {
  dashboard: () => apiRequest('/api/student/dashboard'),
  classes: () => apiRequest('/api/student/classes'),
  classDetail: (id) => apiRequest(`/api/student/classes/${id}`),
  schedule: (days = 14) => apiRequest(`/api/student/schedule?days=${days}`),
  lessons: () => apiRequest('/api/student/lessons'),
  lesson: (materialId) => apiRequest(`/api/student/lessons/${materialId}`),
  startLesson: (materialId) => postJson(`/api/student/lessons/${materialId}/attempt`),
  saveAttempt: (id, body) => patchJson(`/api/student/attempts/${id}`, body),
  completeLesson: (id) => postJson(`/api/student/attempts/${id}/complete`),
  restartLesson: (id) => postJson(`/api/student/attempts/${id}/restart`),
  assignments: () => apiRequest('/api/student/assignments'),
  assignment: (id) => apiRequest(`/api/student/assignments/${id}`),
  startAssignment: (id) => postJson(`/api/student/assignments/${id}/start`),
  submitAssignment: (id) => postJson(`/api/student/assignments/${id}/submit`),
  retryAssignment: (id) => postJson(`/api/student/assignments/${id}/retry`),
  words: () => apiRequest('/api/student/words'),
  addWord: (body) => postJson('/api/student/words', body),
  importWords: (items) => postJson('/api/student/words/import', { items }),
  updateWord: (id, body) => patchJson(`/api/student/words/${id}`, body),
  removeWord: (id) => apiRequest(`/api/student/words/${id}`, { method: 'DELETE' }),
  reviewWord: (id, correct) => postJson(`/api/student/words/${id}/review`, { correct }),
};

/**
 * Words saved with "Save to dictionary" before the dictionary moved to the
 * database live in this browser. Move them once per browser and user.
 */
export async function importLegacyDictionary(userId) {
  if (typeof window === 'undefined' || !userId) return 0;
  const key = `flowedu_student_dictionary_${userId}`;
  const flag = `flowedu_dictionary_imported_${userId}`;
  if (localStorage.getItem(flag)) return 0;
  let items = [];
  try {
    items = JSON.parse(localStorage.getItem(key) ?? '[]');
  } catch {
    items = [];
  }
  if (!Array.isArray(items) || !items.length) {
    localStorage.setItem(flag, '1');
    return 0;
  }
  const result = await studentApi.importWords(
    items.filter((item) => item?.word).map((item) => ({ word: String(item.word), translation: String(item.translation ?? '') })),
  );
  localStorage.setItem(flag, '1');
  return result.added ?? 0;
}
