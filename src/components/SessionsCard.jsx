'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest, deleteJson } from '@/lib/client-api';

function describeAgent(agent) {
  if (!agent) return 'Unknown device';
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /OPR\//.test(agent)
      ? 'Opera'
      : /Firefox\//.test(agent)
        ? 'Firefox'
        : /Chrome\//.test(agent)
          ? 'Chrome'
          : /Safari\//.test(agent)
            ? 'Safari'
            : 'Browser';
  const system = /Android/.test(agent)
    ? 'Android'
    : /iPhone|iPad/.test(agent)
      ? 'iOS'
      : /Windows/.test(agent)
        ? 'Windows'
        : /Mac OS X/.test(agent)
          ? 'macOS'
          : /Linux/.test(agent)
            ? 'Linux'
            : '';
  return system ? `${browser} on ${system}` : browser;
}

function formatWhen(value) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Signed-in devices (refresh-token sessions): sign out one, or all of them. */
export default function SessionsCard() {
  const router = useRouter();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    apiRequest('/api/auth/sessions')
      .then((items) => setSessions(Array.isArray(items) ? items : []))
      .catch(() => setError('Could not load the list of devices.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function revoke(id) {
    setBusy(id);
    setError('');
    try {
      await deleteJson(`/api/auth/sessions/${id}`);
      load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function signOutEverywhere() {
    setBusy('all');
    setError('');
    try {
      const response = await fetch('/api/auth/logout-all', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out the other devices.');
      router.push('/login');
      router.refresh();
    } catch (requestError) {
      setError(requestError.message);
      setBusy('');
    }
  }

  return (
    <div className="flow-card p-4 mt-3">
      <h2 className="h5 mb-1">Signed-in devices</h2>
      <div className="small text-secondary mb-3">
        You stay signed in on a device for 30 days after you last used it. Changing the password signs out
        all other devices.
      </div>

      {error && <div className="text-danger small mb-3" role="alert">{error}</div>}

      {sessions === null && !error && <div className="small text-secondary">Loading…</div>}

      {sessions?.length > 0 && (
        <ul className="list-group mb-3">
          {sessions.map((item) => (
            <li key={item.id} className="list-group-item d-flex justify-content-between align-items-center gap-3">
              <div>
                <div className="fw-semibold">
                  {describeAgent(item.userAgent)}
                  {item.current && <span className="badge rounded-pill bg-success ms-2">This device</span>}
                </div>
                <div className="small text-secondary">
                  Last active {formatWhen(item.lastUsedAt)} · signed in {formatWhen(item.createdAt)}
                </div>
              </div>
              {!item.current && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  disabled={Boolean(busy)}
                  onClick={() => revoke(item.id)}
                >
                  {busy === item.id ? 'Signing out…' : 'Sign out'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="d-flex justify-content-end">
        <button
          type="button"
          className="btn btn-outline-danger"
          disabled={Boolean(busy)}
          onClick={signOutEverywhere}
        >
          {busy === 'all' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
          Sign out of all devices
        </button>
      </div>
    </div>
  );
}
