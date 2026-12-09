'use client';

import { useEffect, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { apiRequest, postJson } from '@/lib/client-api';
import { DEFAULT_STUDENT_TIMEZONE, TIMEZONES } from '@/lib/timezones';

const STORAGE_KEY = 'flowedu_students';

const INITIAL_STUDENTS = [
  {
    name: 'Anna Koval',
    email: 'anna@example.com',
    access: '20 lessons',
    remaining: '12 lessons left',
    next: 'Mon 16:00',
    status: 'Active',
    hidden: false,
  },
  {
    name: 'Mark Turner',
    email: 'mark@example.com',
    access: '7 days',
    remaining: 'Expires 28 Nov 2026',
    next: 'Tue 19:30',
    status: 'Active',
    hidden: false,
  },
  {
    name: 'Sophia Reed',
    email: 'sophia@example.com',
    access: '10 lessons',
    remaining: 'Expired 12 Nov 2026',
    next: '—',
    status: 'Expired',
    hidden: false,
  },
];

const EMPTY_INVITE = {
  name: '',
  email: '',
  timezone: DEFAULT_STUDENT_TIMEZONE,
};

function readSavedStudents() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_STUDENTS;
  } catch {
    return INITIAL_STUDENTS;
  }
}

function mergeRemoteStudents(remote, local) {
  const localByEmail = new Map(
    local.map((student) => [String(student.email).toLowerCase(), student]),
  );

  return remote.map((student) => {
    const saved = localByEmail.get(String(student.email).toLowerCase());

    return {
      ...student,
      access: saved?.access ?? 'No access yet',
      remaining: saved?.remaining ?? '—',
      next: saved?.next ?? '—',
      status: saved?.status ?? 'Active',
      hidden: saved?.hidden ?? false,
    };
  });
}

export default function StudentsView() {
  const [students, setStudents] = useState(INITIAL_STUDENTS);
  const [view, setView] = useState('active');
  const [query, setQuery] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState(EMPTY_INVITE);
  const [inviteError, setInviteError] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setStudents(readSavedStudents());

    let active = true;
    apiRequest('/api/classes/students')
      .then((remote) => {
        if (active && Array.isArray(remote) && remote.length > 0) {
          setStudents((current) => mergeRemoteStudents(remote, current));
        }
      })
      .catch(() => {
        // Keep the local list when the API is unavailable.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
  }, [students]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const hiddenCount = students.filter((student) => student.hidden).length;
  const visible = students.filter((student) => {
    const matchesView = view === 'hidden' ? student.hidden : !student.hidden;
    const matchesQuery =
      student.name.toLowerCase().includes(query.toLowerCase()) ||
      student.email.toLowerCase().includes(query.toLowerCase());
    return matchesView && matchesQuery;
  });

  function updateStudent(email, changes) {
    setStudents((current) =>
      current.map((student) => (student.email === email ? { ...student, ...changes } : student)),
    );
  }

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

      setStudents((current) =>
        current.some(
          (student) => student.email.toLowerCase() === created.email.toLowerCase(),
        )
          ? current
          : [
              ...current,
              {
                id: created.id,
                name: created.name,
                email: created.email,
                access: 'No access yet',
                remaining: 'Invitation sent',
                next: '—',
                status: created.status ?? 'Invited',
                hidden: false,
              },
            ],
      );
      setView('active');
      setQuery('');
      setNotice(`Invitation sent to ${created.email}.`);
      closeInvite();
    } catch (error) {
      setInviteError(error.message ?? 'Could not send the invitation');
    } finally {
      setInviteLoading(false);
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

      <div className="flow-card p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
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
        <input
          className="form-control w-auto flex-grow-1"
          style={{ minWidth: '220px' }}
          placeholder="Search students"
          aria-label="Search students"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {view === 'hidden' && (
        <div className="alert alert-light border small mb-3">
          Hidden students are excluded from the main list. Change their status here and restore them when needed.
        </div>
      )}

      <div className="flow-card p-4">
        <div className="table-responsive">
          <table className="table align-middle mb-0 flow-table-stack">
            <thead>
              <tr>
                <th>Student</th>
                <th>Access</th>
                <th>Remaining</th>
                <th>Next class</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-secondary py-4">
                    No students here.
                  </td>
                </tr>
              ) : (
                visible.map((student) => (
                  <tr key={student.id ?? student.email}>
                    <td>
                      <div className="fw-semibold">{student.name}</div>
                      <div className="text-secondary small">{student.email}</div>
                    </td>
                    <td data-label="Access">{student.access}</td>
                    <td data-label="Remaining">{student.remaining}</td>
                    <td data-label="Next class">{student.next}</td>
                    <td data-label="Status">
                      <span
                        className={`badge rounded-pill ${
                          student.status === 'Active'
                            ? 'bg-success'
                            : student.status === 'Invited'
                              ? 'bg-info text-dark'
                              : 'bg-secondary'
                        }`}
                      >
                        {student.status}
                      </span>
                    </td>
                    <td className="text-end flow-table-stack-actions">
                      {view === 'active' ? (
                        student.status === 'Expired' ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => updateStudent(student.email, { hidden: true })}
                          >
                            Hide
                          </button>
                        ) : (
                          <button type="button" className="btn btn-sm btn-outline-primary">Open</button>
                        )
                      ) : (
                        <div className="d-flex gap-2 justify-content-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => updateStudent(student.email, { hidden: false })}
                          >
                            Restore
                          </button>
                          {student.status === 'Expired' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success"
                              onClick={() =>
                                updateStudent(student.email, {
                                  status: 'Active',
                                  hidden: false,
                                  remaining: 'New access pending',
                                })
                              }
                            >
                              Set active
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showInvite && (
        <ModalShell title="Invite student" onClose={closeInvite}>
          <form onSubmit={handleInvite} className="p-4">
            <p className="text-secondary small">
              A student account will be created and the login details will be sent by email.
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
