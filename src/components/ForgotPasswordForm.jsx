'use client';

import { useState } from 'react';
import Link from 'next/link';
import { postJson } from '@/lib/client-api';

export default function ForgotPasswordForm() {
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
      setError(requestError.message ?? 'Could not send the reset link');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h2 className="mb-3">Reset password</h2>
      <p className="text-secondary small">
        Enter your email and we will send a link to choose a new password.
      </p>

      {error && <div className="alert alert-danger">{error}</div>}

      {sent ? (
        <div className="alert alert-success" role="status">
          If the email exists, a reset link has been sent.
        </div>
      ) : (
        <>
          <div className="mb-4">
            <label className="form-label" htmlFor="forgot-email">Email</label>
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
            {loading ? 'Sending...' : 'Send reset link'}
          </button>
        </>
      )}

      <div className="text-center mt-3">
        <Link href="/login" className="small">Back to sign in</Link>
      </div>
    </form>
  );
}
