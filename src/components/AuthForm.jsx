'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ROLE, homePathFor } from '@/lib/roles';
import { rememberEmail, takeRememberedEmail } from '@/lib/prefill';
import { browserTimeZone } from '@/lib/timezones';
import { useI18n } from '@/components/I18nProvider';

/** Sign-in form, or the teacher sign-up form (students are invited by their teacher). */
export default function AuthForm({ mode, title }) {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [loading, setLoading] = useState(false);

  const isRegister = mode === 'register';

  // Filled in after activation (kept out of the URL on purpose).
  useEffect(() => {
    const remembered = takeRememberedEmail();
    if (remembered) setEmail(remembered);
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setErrorCode('');

    const payload = { email, password };
    if (isRegister) {
      payload.role = ROLE.TEACHER;
      payload.displayName = displayName || undefined;
      // Lesson times start in the teacher's own time zone (changeable in the profile).
      payload.timezone = browserTimeZone() || undefined;
    }

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.message ?? t('auth.genericError'));
        setErrorCode(data.code ?? '');
        setLoading(false);
        return;
      }

      router.push(homePathFor(data.user.role));
      router.refresh();
    } catch {
      setError(t('auth.noServer'));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h1 className="h2 mb-4">{title ?? (isRegister ? t('auth.createTeacher') : t('auth.signIn'))}</h1>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
          {errorCode === 'ACCOUNT_NOT_ACTIVATED' && (
            <div className="mt-2">
              <Link href="/activate" className="alert-link" onClick={() => rememberEmail(email)}>
                {t('auth.newActivation')}
              </Link>
            </div>
          )}
        </div>
      )}

      {isRegister && (
        <>
          <div className="mb-3">
            <label className="form-label">{t('auth.name')}</label>
            <input
              className="form-control"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder={t('auth.namePlaceholder')}
            />
          </div>
        </>
      )}

      <div className="mb-3">
        <label className="form-label">{t('auth.email')}</label>
        <input
          type="email"
          className="form-control"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>

      <div className="mb-3">
        <label className="form-label">{t('auth.password')}</label>
        <input
          type="password"
          className="form-control"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          required
        />
      </div>

      {!isRegister && (
        <div className="mb-4 text-end">
          <Link href="/forgot-password" className="small">{t('auth.forgot')}</Link>
        </div>
      )}

      <button className="btn btn-primary w-100" disabled={loading}>
        {loading ? t('auth.wait') : isRegister ? t('auth.createAccount') : t('auth.signIn')}
      </button>
    </form>
  );
}
