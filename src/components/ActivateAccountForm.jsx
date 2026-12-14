'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { postJson } from '@/lib/client-api';
import { rememberEmail, takeRememberedEmail } from '@/lib/prefill';

const LINK_PROBLEMS = new Set(['ACTIVATION_LINK_EXPIRED', 'ACTIVATION_LINK_REPLACED']);

/**
 * The invited student opens the link from the email, chooses a password and
 * then signs in. Expired or replaced links can request a new email right here;
 * without a link the page offers the "send me a new link" form by email.
 */
export default function ActivateAccountForm({ token }) {
  const [phase, setPhase] = useState(token ? 'checking' : 'request');
  const [account, setAccount] = useState(null);
  const [problem, setProblem] = useState(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const remembered = takeRememberedEmail();
    if (remembered) setEmail(remembered);
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    postJson('/api/auth/activation/check', { token })
      .then((data) => {
        if (!active) return;
        setAccount(data);
        setPhase('ready');
      })
      .catch((requestError) => {
        if (!active) return;
        setProblem({ code: requestError.code, message: requestError.message });
        setPhase(requestError.code === 'ALREADY_ACTIVE' ? 'active' : 'problem');
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function activate(event) {
    event.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const data = await postJson('/api/auth/activate', { token, password });
      setAccount((current) => ({ ...current, email: data.email }));
      rememberEmail(data.email);
      setPhase('done');
    } catch (requestError) {
      if (LINK_PROBLEMS.has(requestError.code) || requestError.code === 'ACTIVATION_LINK_INVALID') {
        setProblem({ code: requestError.code, message: requestError.message });
        setPhase('problem');
      } else if (requestError.code === 'ALREADY_ACTIVE') {
        setPhase('active');
      } else {
        setError(requestError.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend(body) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const data = await postJson('/api/auth/activation/resend', body);
      setNotice(data.message);
    } catch (requestError) {
      if (requestError.code === 'ALREADY_ACTIVE') setPhase('active');
      else setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const signInHref = '/login?as=student';

  return (
    <div className="flow-card p-4 p-md-5">
      <h1 className="h2 mb-3">Activate your account</h1>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      {phase === 'checking' && (
        <p className="text-secondary mb-0" role="status">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          Checking your link…
        </p>
      )}

      {phase === 'ready' && (
        <form onSubmit={activate}>
          <p className="text-secondary">
            {account?.name ? `Hello ${account.name}! ` : ''}Choose a password for{' '}
            <strong>{account?.email}</strong>. You will sign in with this email and password.
          </p>
          <div className="mb-3">
            <label className="form-label" htmlFor="activate-password">New password</label>
            <input
              id="activate-password"
              type="password"
              className="form-control"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
            <div className="form-text">At least 8 characters.</div>
          </div>
          <div className="mb-4">
            <label className="form-label" htmlFor="activate-confirm">Repeat the password</label>
            <input
              id="activate-confirm"
              type="password"
              className="form-control"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
          </div>
          <button className="btn btn-primary w-100" disabled={busy}>
            {busy ? 'Saving…' : 'Activate account'}
          </button>
        </form>
      )}

      {phase === 'done' && (
        <>
          <div className="alert alert-success" role="status">
            Your account is active. Sign in with your email and the new password.
          </div>
          <Link href={signInHref} onClick={() => account?.email && rememberEmail(account.email)} className="btn btn-primary w-100">
            Go to sign in
          </Link>
        </>
      )}

      {phase === 'active' && (
        <>
          <p className="text-secondary">This account is already active.</p>
          <Link href={signInHref} onClick={() => account?.email && rememberEmail(account.email)} className="btn btn-primary w-100">
            Go to sign in
          </Link>
          <p className="small text-secondary text-center mt-3 mb-0">
            Forgot the password? <Link href="/forgot-password">Reset it</Link>
          </p>
        </>
      )}

      {phase === 'problem' && (
        <>
          <div className="alert alert-warning" role="alert">{problem?.message}</div>
          {LINK_PROBLEMS.has(problem?.code) ? (
            <button
              type="button"
              className="btn btn-primary w-100"
              disabled={busy || Boolean(notice)}
              onClick={() => resend({ token })}
            >
              {busy ? 'Sending…' : 'Send me a new link'}
            </button>
          ) : (
            <button type="button" className="btn btn-outline-primary w-100" onClick={() => setPhase('request')}>
              Request a new link by email
            </button>
          )}
        </>
      )}

      {phase === 'request' && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            resend({ email });
          }}
        >
          <p className="text-secondary">
            Your teacher created your account and we emailed you an activation link. If you cannot find it
            or it has expired, enter your email and we will send a new one.
          </p>
          <div className="mb-3">
            <label className="form-label" htmlFor="activate-email">Email</label>
            <input
              id="activate-email"
              type="email"
              className="form-control"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <button className="btn btn-primary w-100" disabled={busy}>
            {busy ? 'Sending…' : 'Send a new activation link'}
          </button>
        </form>
      )}
    </div>
  );
}
