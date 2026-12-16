'use client';

import { useCallback, useEffect, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { EmptyState } from '@/components/student/StudentUi';
import { apiRequest, postJson } from '@/lib/client-api';
import { intlLocale } from '@/lib/i18n/config';
import { DEFAULT_STUDENT_TIMEZONE, browserTimeZone, timeZoneOptions } from '@/lib/timezones';
import { useI18n } from '@/components/I18nProvider';

const HIDDEN_KEY = 'flowedu_hidden_students';

// Row actions (Resend invite, Hide / Restore) and the Active / Hidden switch are
// turned off for now. While off, every student is listed (nobody stays hidden).
const SHOW_ROW_ACTIONS = false;

const EMPTY_INVITE = {
  name: '',
  email: '',
  timezone: DEFAULT_STUDENT_TIMEZONE,
};

// Access status -> i18n key; tone colours the badge.
const STATUS_KEYS = {
  offered: 'stu.status.invited',
  accepted: 'stu.status.accepted',
  active: 'stu.status.active',
  expired: 'stu.status.expired',
  frozen: 'stu.status.frozen',
};

function formatDate(value, t) {
  return new Date(value).toLocaleDateString(intlLocale(t.locale), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Table cells for one roster row, all derived from the student's real access record. */
function describeAccess(access, t) {
  if (!access) return { access: t('stu.noAccessYet'), remaining: '—', status: t('stu.noAccess'), tone: 'bg-secondary' };

  const expired =
    access.status === 'expired' ||
    (access.expiresAt && new Date(access.expiresAt).getTime() < Date.now());
  const code = access.frozen ? 'frozen' : expired ? 'expired' : STATUS_KEYS[access.status] ? access.status : 'active';
  const status = t(STATUS_KEYS[code]);
  const tone = code === 'active' ? 'bg-success' : code === 'offered' || code === 'accepted' ? 'bg-info text-dark' : 'bg-secondary';

  if (access.mode === 'days') {
    return {
      access: t('stu.byDays'),
      remaining: access.expiresAt
        ? t(expired ? 'stu.expiredOn' : 'stu.until', { date: formatDate(access.expiresAt, t) })
        : '—',
      status,
      tone,
    };
  }

  const left = Number(access.remaining) || 0;
  return {
    access: t('stu.byLessons'),
    remaining: t('stu.lessonsLeft', { count: left }),
    status,
    tone,
  };
}

function readHidden() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export default function StudentsView() {
  const { t } = useI18n();
  const [students, setStudents] = useState([]);
  // Full zone list is built in the browser (after mount) to keep hydration stable.
  const [zoneList, setZoneList] = useState([]);

  useEffect(() => {
    setZoneList(timeZoneOptions());
    // A new student is most likely in the teacher's own zone.
    const own = browserTimeZone();
    if (own) setInviteForm((current) => (current.timezone === DEFAULT_STUDENT_TIMEZONE ? { ...current, timezone: own } : current));
  }, []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [hidden, setHidden] = useState(() => new Set());
  const [view, setView] = useState('active');
  const [query, setQuery] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState(EMPTY_INVITE);
  const [inviteError, setInviteError] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [resendingId, setResendingId] = useState('');

  const load = useCallback(() => {
    return apiRequest('/api/classes/roster')
      .then((items) => {
        setStudents(Array.isArray(items) ? items : []);
        setLoadError('');
      })
      .catch(() => setLoadError(t('stu.loadFailed')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    // The old fake list lived here; it is not used any more.
    localStorage.removeItem('flowedu_students');
    setHidden(readHidden());
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  function setStudentHidden(id, value) {
    setHidden((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
      return next;
    });
  }

  const hiddenCount = students.filter((student) => hidden.has(student.id)).length;
  const needle = query.trim().toLowerCase();
  const visible = students.filter((student) => {
    const matchesView = !SHOW_ROW_ACTIONS
      || (view === 'hidden' ? hidden.has(student.id) : !hidden.has(student.id));
    const matchesQuery =
      !needle ||
      student.name.toLowerCase().includes(needle) ||
      student.email.toLowerCase().includes(needle);
    return matchesView && matchesQuery;
  });

  function closeInvite() {
    setShowInvite(false);
    setInviteError('');
    setInviteForm({ ...EMPTY_INVITE, timezone: browserTimeZone() || DEFAULT_STUDENT_TIMEZONE });
  }

  async function handleInvite(event) {
    event.preventDefault();
    setInviteLoading(true);
    setInviteError('');

    try {
      const created = await postJson('/api/auth/invite', inviteForm);
      await load();
      setView('active');
      setQuery('');
      setNotice(
        created.status === 'Invitation resent'
          ? t('stu.alreadyInvited', { email: created.email })
          : t('stu.invited', { email: created.email }),
      );
      closeInvite();
    } catch (error) {
      setInviteError(error.message ?? t('stu.inviteFailed'));
    } finally {
      setInviteLoading(false);
    }
  }

  async function resendInvitation(student) {
    setActionError('');
    setResendingId(student.id);
    try {
      await postJson(`/api/auth/invite/${student.id}/resend`);
      setNotice(t('stu.resent', { email: student.email }));
    } catch (error) {
      setActionError(error.message ?? t('stu.resendFailed'));
      if (error.status === 409) load();
    } finally {
      setResendingId('');
    }
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">{t('nav.students')}</h1>
          <span className="text-secondary small">{t('stu.subtitle')}</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowInvite(true)}
        >
          {t('stu.invite')}
        </button>
      </div>

      {notice && (
        <div className="alert alert-success py-2" role="status">
          {notice}
        </div>
      )}
      {actionError && (
        <div className="alert alert-danger py-2 d-flex justify-content-between align-items-center" role="alert">
          <span>{actionError}</span>
          <button type="button" className="btn-close" aria-label={t('common.close')} onClick={() => setActionError('')}></button>
        </div>
      )}

      <div className="flow-card p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
        {SHOW_ROW_ACTIONS && (
        <div className="btn-group btn-group-sm" role="group" aria-label={t('stu.list')}>
          <button
            type="button"
            className={`btn ${view === 'active' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setView('active')}
          >
            {t('stu.status.active')}
          </button>
          <button
            type="button"
            className={`btn ${view === 'hidden' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setView('hidden')}
          >
            {t('stu.hidden', { n: hiddenCount })}
          </button>
        </div>
        )}
        <input
          className="form-control w-auto flex-grow-1"
          style={{ minWidth: '220px' }}
          placeholder={t('stu.search')}
          aria-label={t('stu.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {SHOW_ROW_ACTIONS && view === 'hidden' && (
        <div className="alert alert-light border small mb-3">
          {t('stu.hiddenNote')}
        </div>
      )}

      {loadError && <div className="alert alert-danger py-2">{loadError}</div>}

      <div className="flow-card p-4">
        {loading ? (
          <div className="text-center text-secondary py-4">{t('tch.loadingStudents')}</div>
        ) : students.length === 0 ? (
          <EmptyState
            icon="fa-user-graduate"
            title={t('stu.noneTitle')}
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowInvite(true)}>
                {t('stu.invite')}
              </button>
            }
          >
            {t('stu.noneText')}
          </EmptyState>
        ) : (
        <div className="table-responsive">
          <table className="table align-middle mb-0 flow-table-stack">
            <thead>
              <tr>
                <th>{t('tch.student')}</th>
                <th>{t('nav.classes')}</th>
                <th>{t('stu.access')}</th>
                <th>{t('stu.remaining')}</th>
                <th>{t('common.status')}</th>
                {SHOW_ROW_ACTIONS && <th>{t('stu.action')}</th>}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={SHOW_ROW_ACTIONS ? 6 : 5}className="text-center text-secondary py-4">
                    {needle
                      ? t('stu.noMatch')
                      : view === 'hidden'
                        ? t('stu.noHidden')
                        : t('stu.allHidden')}
                  </td>
                </tr>
              ) : (
                visible.map((student) => {
                  const info = describeAccess(student.access, t);
                  const isHidden = hidden.has(student.id);
                  return (
                  <tr key={student.id}>
                    <td>
                      <div className="fw-semibold">{student.name}</div>
                      <div className="text-secondary small">{student.email}</div>
                      {student.accountStatus === 'pending_activation' && (
                        <span className="badge rounded-pill bg-warning text-dark mt-1">{t('stu.pending')}</span>
                      )}
                      {student.accountStatus === 'blocked' && (
                        <span className="badge rounded-pill bg-danger mt-1">{t('stu.blocked')}</span>
                      )}
                    </td>
                    <td data-label={t('nav.classes')}>
                      {student.classes?.length
                        ? student.classes.map((item) => item.name).join(', ')
                        : <span className="text-secondary">{t('stu.notInClass')}</span>}
                    </td>
                    <td data-label={t('stu.access')}>{info.access}</td>
                    <td data-label={t('stu.remaining')}>{info.remaining}</td>
                    <td data-label={t('common.status')}>
                      <span
                        className={`badge rounded-pill ${info.tone}`}
                      >
                        {info.status}
                      </span>
                    </td>
                    {SHOW_ROW_ACTIONS && (
                    <td className="text-end flow-table-stack-actions">
                      {student.accountStatus === 'pending_activation' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary me-2"
                          disabled={resendingId === student.id}
                          onClick={() => resendInvitation(student)}
                        >
                          {resendingId === student.id ? t('profile.sending') : t('stu.resend')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setStudentHidden(student.id, !isHidden)}
                      >
                        {isHidden ? t('stu.restore') : t('stu.hide')}
                      </button>
                    </td>
                    )}
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {showInvite && (
        <ModalShell title={t('stu.invite')} onClose={closeInvite}>
          <form onSubmit={handleInvite} className="p-4">
            <p className="text-secondary small">
              A student account will be created right away. The student gets an email with a link to choose a password; the link works for 24 hours.
            </p>

            {inviteError && <div className="alert alert-danger">{inviteError}</div>}

            <div className="mb-3">
              <label className="form-label" htmlFor="invite-name">{t('auth.name')}</label>
              <input
                id="invite-name"
                className="form-control"
                value={inviteForm.name}
                onChange={(event) =>
                  setInviteForm((current) => ({ ...current, name: event.target.value }))
                }
                minLength={2}
                maxLength={120}
                required
              />
            </div>

            <div className="mb-3">
              <label className="form-label" htmlFor="invite-email">{t('auth.email')}</label>
              <input
                id="invite-email"
                type="email"
                className="form-control"
                value={inviteForm.email}
                onChange={(event) =>
                  setInviteForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
                required
              />
            </div>

            <div className="mb-4">
              <label className="form-label" htmlFor="invite-timezone">{t('profile.timezone')}</label>
              <select
                id="invite-timezone"
                className="form-select"
                value={inviteForm.timezone}
                onChange={(event) =>
                  setInviteForm((current) => ({
                    ...current,
                    timezone: event.target.value,
                  }))
                }
                required
              >
                {(zoneList.length ? timeZoneOptions(inviteForm.timezone) : [{ value: inviteForm.timezone, label: inviteForm.timezone }]).map((timezone) => (
                  <option key={timezone.value} value={timezone.value}>
                    {timezone.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={closeInvite}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={inviteLoading}>
                {inviteLoading ? t('auth.sending') : t('stu.sendInvite')}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
