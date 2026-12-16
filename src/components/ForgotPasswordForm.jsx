'use client';

import { useState } from 'react';
import Link from 'next/link';
import { postJson } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';

export default function ForgotPasswordForm() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      await postJson('/api/auth/forgot-password', { email });
      setSent(true);
    } catch (requestError) {
      setError(requestError.message ?? t('auth.resetFailed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h2 className="mb-3">{t('auth.resetTitle')}</h2>
      <p className="text-secondary small">
        {t('auth.resetIntro')}
      </p>

      {error && <div className="alert alert-danger">{error}</div>}

      {sent ? (
        <div className="alert alert-success" role="status">
          {t('auth.resetSent')}
        </div>
      ) : (
        <>
          <div className="mb-4">
            <label className="form-label" htmlFor="forgot-email">{t('auth.email')}</label>
            <input
              id="forgot-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <button className="btn btn-primary w-100" disabled={loading}>
            {loading ? t('auth.sending') : t('auth.sendReset')}
          </button>
        </>
      )}

      <div className="text-center mt-3">
        <Link href="/login" className="small">{t('auth.backToSignIn')}</Link>
      </div>
    </form>
  );
}
