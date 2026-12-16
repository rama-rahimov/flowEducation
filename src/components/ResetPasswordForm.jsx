'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { postJson } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';

export default function ResetPasswordForm() {
  const { t } = useI18n();
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const tokenFromUrl = new URLSearchParams(window.location.search).get('token');
    if (!tokenFromUrl) {
      setError(t('auth.invalidReset'));
      return;
    }
    setToken(tokenFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError(t('auth.mismatch'));
      return;
    }

    setLoading(true);

    try {
      await postJson('/api/auth/reset-password', { token, password });
      setDone(true);
    } catch (requestError) {
      setError(requestError.message ?? t('auth.updateFailed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h2 className="mb-3">{t('auth.newPasswordTitle')}</h2>

      {error && <div className="alert alert-danger">{error}</div>}

      {done ? (
        <>
          <div className="alert alert-success" role="status">
            {t('auth.passwordUpdated')}
          </div>
          <Link href="/login" className="btn btn-primary w-100">{t('auth.goSignIn')}</Link>
        </>
      ) : (
        <>
          <div className="mb-3">
            <label className="form-label" htmlFor="reset-password">{t('auth.newPassword')}</label>
            <input
              id="reset-password"
              type="password"
              className="form-control"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </div>

          <div className="mb-4">
            <label className="form-label" htmlFor="reset-confirm">{t('auth.confirmPassword')}</label>
            <input
              id="reset-confirm"
              type="password"
              className="form-control"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              required
            />
          </div>

          <button className="btn btn-primary w-100" disabled={loading || !token}>
            {loading ? t('auth.saving') : t('auth.saveNewPassword')}
          </button>
        </>
      )}
    </form>
  );
}
