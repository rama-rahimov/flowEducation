'use client';

import { useCallback, useEffect, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { EmptyState } from '@/components/student/StudentUi';
import { apiRequest, postJson } from '@/lib/client-api';
import { DEFAULT_STUDENT_TIMEZONE, TIMEZONES } from '@/lib/timezones';

const HIDDEN_KEY = 'flowedu_hidden_students';

// Row actions (Resend invite, Hide / Restore) and the Active / Hidden switch are
// turned off for now. While off, every student is listed (nobody stays hidden).
const SHOW_ROW_ACTIONS = false;

const EMPTY_INVITE = {
  name: '',
  email: '',
  timezone: DEFAULT_STUDENT_TIMEZONE,
};

const STATUS_LABELS = {
  offered: 'Invited',
  accepted: 'Accepted',
  active: 'Active',
  expired: 'Expired',
  frozen: 'Frozen',
};

function formatDate(value) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Table cells for one roster row, all derived from the student's real access record. */
function describeAccess(access) {
  if (!access) return { access: 'No access yet', remaining: '—', status: 'No access' };

  const expired =
    access.status === 'expired' ||
    (access.expiresAt && new Date(access.expiresAt).getTime() < Date.now());
  const status = access.frozen ? 'Frozen' : expired ? 'Expired' : STATUS_LABELS[access.status] ?? 'Active';

  if (access.mode === 'days') {
    return {
      access: 'By days',
      remaining: access.expiresAt
        ? `${expired ? 'Expired' : 'Until'} ${formatDate(access.expiresAt)}`
        : '—',
      status,
    };
  }

  const left = Number(access.remaining) || 0;
  return {
    access: 'By lessons',
    remaining: `${left} ${left === 1 ? 'lesson' : 'lessons'} left`,
    status,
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
  const [students, setStudents] = useState([]);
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
      .catch(() => setLoadError('Could not load students. Please refresh the page.'))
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
    setInviteForm(EMPTY_INVITE);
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
          ? `${created.email} is already invited and not activated yet: a new activation link was sent.`
          : `Invitation sent to ${created.email}.`,
      );
      closeInvite();
    } catch (error) {
      setInviteError(error.message ?? 'Could not send the invitation');
    } finally {
      setInviteLoading(false);
    }
  }

  async function resendInvitation(student) {
    setActionError('');
    setResendingId(student.id);
    try {
      await postJson(`/api/auth/invite/${student.id}/resend`);
      setNotice(`A new activation link was sent to ${student.email}. It works for 24 hours.`);
    } catch (error) {
      setActionError(error.message ?? 'Could not resend the invitation');
      if (error.status === 409) load();
    } finally {
      setResendingId('');
    }
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Students</h1>
          <span className="text-secondary small">Manage access and classes</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowInvite(true)}
        >
          Invite student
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
          <button type="button" className="btn-close" aria-label="Close" onClick={() => setActionError('')}></button>
        </div>
      )}

      <div className="flow-card p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
        {SHOW_ROW_ACTIONS && (
        <div className="btn-group btn-group-sm" role="group" aria-label="Student list">
          <button
            type="button"
            className={`btn ${view === 'active' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setView('active')}
          >
            Active
          </button>
          <button
            type="button"
            className={`btn ${view === 'hidden' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setView('hidden')}
          >
            Hidden ({hiddenCount})
          </button>
        </div>
        )}
        <input
          className="form-control w-auto flex-grow-1"
          style={{ minWidth: '220px' }}
          placeholder="Search students"
          aria-label="Search students"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {SHOW_ROW_ACTIONS && view === 'hidden' && (
        <div className="alert alert-light border small mb-3">
          Hidden students are only hidden from your main list on this device. Restore them at any time.
        </div>
      )}

      {loadError && <div className="alert alert-danger py-2">{loadError}</div>}

      <div className="flow-card p-4">
        {loading ? (
          <div className="text-center text-secondary py-4">Loading students…</div>
        ) : students.length === 0 ? (
          <EmptyState
            icon="fa-user-graduate"
            title="No students yet"
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowInvite(true)}>
                Invite student
              </button>
            }
          >
            Invite a student by email: they get an activation link, and you can add them to a class and give them access.
          </EmptyState>
        ) : (
        <div className="table-responsive">
          <table className="table align-middle mb-0 flow-table-stack">
            <thead>
              <tr>
                <th>Student</th>
                <th>Classes</th>
                <th>Access</th>
                <th>Remaining</th>
                <th>Status</th>
                {SHOW_ROW_ACTIONS && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={SHOW_ROW_ACTIONS ? 6 : 5}className="text-center text-secondary py-4">
                    {needle
                      ? 'No students match this search.'
                      : view === 'hidden'
                        ? 'No hidden students.'
                        : 'All students are hidden.'}
                  </td>
                </tr>
              ) : (
                visible.map((student) => {
                  const info = describeAccess(student.access);
                  const isHidden = hidden.has(student.id);
                  return (
                  <tr key={student.id}>
                    <td>
                      <div className="fw-semibold">{student.name}</div>
                      <div className="text-secondary small">{student.email}</div>
                      {student.accountStatus === 'pending_activation' && (
                        <span className="badge rounded-pill bg-warning text-dark mt-1">Pending activation</span>
                      )}
                      {student.accountStatus === 'blocked' && (
                        <span className="badge rounded-pill bg-danger mt-1">Blocked</span>
                      )}
                    </td>
                    <td data-label="Classes">
                      {student.classes?.length
                        ? student.classes.map((item) => item.name).join(', ')
                        : <span className="text-secondary">Not in a class</span>}
                    </td>
                    <td data-label="Access">{info.access}</td>
                    <td data-label="Remaining">{info.remaining}</td>
                    <td data-label="Status">
                      <span
                        className={`badge rounded-pill ${
                          info.status === 'Active'
                            ? 'bg-success'
                            : info.status === 'Invited' || info.status === 'Accepted'
                              ? 'bg-info text-dark'
                              : 'bg-secondary'
                        }`}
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
                          {resendingId === student.id ? 'Sending…' : 'Resend invite'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setStudentHidden(student.id, !isHidden)}
                      >
                        {isHidden ? 'Restore' : 'Hide'}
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
        <ModalShell title="Invite student" onClose={closeInvite}>
          <form onSubmit={handleInvite} className="p-4">
            <p className="text-secondary small">
              A student account will be created right away. The student gets an email with a link to choose a password; the link works for 24 hours.
            </p>

            {inviteError && <div className="alert alert-danger">{inviteError}</div>}

            <div className="mb-3">
              <label className="form-label" htmlFor="invite-name">Name</label>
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
              <label className="form-label" htmlFor="invite-email">Email</label>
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
              <label className="form-label" htmlFor="invite-timezone">Timezone</label>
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
                {TIMEZONES.map((timezone) => (
                  <option key={timezone.value} value={timezone.value}>
                    {timezone.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={closeInvite}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={inviteLoading}>
                {inviteLoading ? 'Sending...' : 'Send invitation'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
