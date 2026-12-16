'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest, deleteJson } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';
import { intlLocale } from '@/lib/i18n/config';

function describeAgent(agent, t) {
  if (!agent) return t('sess.unknown');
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
            : t('sess.browser');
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

function formatWhen(value, t) {
  return new Date(value).toLocaleString(intlLocale(t.locale), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Signed-in devices (refresh-token sessions): sign out one, or all of them. */
export default function SessionsCard() {
  const { t } = useI18n();
  const router = useRouter();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    apiRequest('/api/auth/sessions')
      .then((items) => setSessions(Array.isArray(items) ? items : []))
      .catch(() => setError(t('sess.loadFailed')));
  }, [t]);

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
      if (!response.ok) throw new Error(t('sess.signOutFailed'));
      router.push('/login');
      router.refresh();
    } catch (requestError) {
      setError(requestError.message);
      setBusy('');
    }
  }

  return (
    <div className="flow-card p-4 mt-3">
      <h2 className="h5 mb-1">{t('sess.title')}</h2>
      <div className="small text-secondary mb-3">
        {t('sess.intro')}
      </div>

      {error && <div className="text-danger small mb-3" role="alert">{error}</div>}

      {sessions === null && !error && <div className="small text-secondary">{t('common.loading')}</div>}

      {sessions?.length > 0 && (
        <ul className="list-group mb-3">
          {sessions.map((item) => (
            <li key={item.id} className="list-group-item d-flex justify-content-between align-items-center gap-3">
              <div>
                <div className="fw-semibold">
                  {describeAgent(item.userAgent, t)}
                  {item.current && <span className="badge rounded-pill bg-success ms-2">{t('sess.thisDevice')}</span>}
                </div>
                <div className="small text-secondary">
                  {t('sess.lastActive', { last: formatWhen(item.lastUsedAt, t), since: formatWhen(item.createdAt, t) })}
                </div>
              </div>
              {!item.current && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  disabled={Boolean(busy)}
                  onClick={() => revoke(item.id)}
                >
                  {busy === item.id ? t('sess.signingOut') : t('sess.signOut')}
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
          {t('sess.signOutAll')}
        </button>
      </div>
    </div>
  );
}
