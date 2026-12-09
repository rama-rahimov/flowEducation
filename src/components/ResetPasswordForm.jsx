'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { postJson } from '@/lib/client-api';

export default function ResetPasswordForm() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const tokenFromUrl = new URLSearchParams(window.location.search).get('token');
    if (!tokenFromUrl) {
      setError('This reset link is invalid. Request a new one.');
      return;
    }
    setToken(tokenFromUrl);
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      await postJson('/api/auth/reset-password', { token, password });
      setDone(true);
    } catch (requestError) {
      setError(requestError.message ?? 'Could not update the password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h2 className="mb-3">Choose a new password</h2>

      {error && <div className="alert alert-danger">{error}</div>}

      {done ? (
        <>
          <div className="alert alert-success" role="status">
            Password updated. You can sign in now.
          </div>
          <Link href="/login" className="btn btn-primary w-100">Go to sign in</Link>
        </>
      ) : (
        <>
          <div className="mb-3">
            <label className="form-label" htmlFor="reset-password">New password</label>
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
            <label className="form-label" htmlFor="reset-confirm">Confirm password</label>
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
            {loading ? 'Saving...' : 'Save new password'}
          </button>
        </>
      )}
    </form>
  );
}
