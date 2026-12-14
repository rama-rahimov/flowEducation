'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ROLE, homePathFor } from '@/lib/roles';
import { rememberEmail, takeRememberedEmail } from '@/lib/prefill';

/** Sign-in form, or the teacher sign-up form (students are invited by their teacher). */
export default function AuthForm({ mode, title }) {
  const router = useRouter();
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
    }

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.message ?? 'Something went wrong');
        setErrorCode(data.code ?? '');
        setLoading(false);
        return;
      }

      router.push(homePathFor(data.user.role));
      router.refresh();
    } catch {
      setError('Could not reach the server');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h1 className="h2 mb-4">{title ?? (isRegister ? 'Create a teacher account' : 'Sign in')}</h1>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
          {errorCode === 'ACCOUNT_NOT_ACTIVATED' && (
            <div className="mt-2">
              <Link href="/activate" className="alert-link" onClick={() => rememberEmail(email)}>
                Send me a new activation link
              </Link>
            </div>
          )}
        </div>
      )}

      {isRegister && (
        <>
          <div className="mb-3">
            <label className="form-label">Name</label>
            <input
              className="form-control"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Elena"
            />
          </div>
        </>
      )}

      <div className="mb-3">
        <label className="form-label">Email</label>
        <input
          type="email"
          className="form-control"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>

      <div className="mb-3">
        <label className="form-label">Password</label>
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
          <Link href="/forgot-password" className="small">Forgot password?</Link>
        </div>
      )}

      <button className="btn btn-primary w-100" disabled={loading}>
        {loading ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}
      </button>
    </form>
  );
}
