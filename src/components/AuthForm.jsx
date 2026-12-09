'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function AuthForm({ mode }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isRegister = mode === 'register';

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');

    const payload = { email, password };
    if (isRegister) {
      payload.role = role;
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
        setLoading(false);
        return;
      }

      const nextPath =
        data.user.role === 2
          ? '/teacher/dashboard'
          : data.user.role === 3
            ? '/admin/catalog'
            : '/student/dashboard';

      router.push(nextPath);
      router.refresh();
    } catch {
      setError('Could not reach the server');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flow-card p-4 p-md-5">
      <h2 className="mb-4">{isRegister ? 'Create account' : 'Sign in'}</h2>

      {error && <div className="alert alert-danger">{error}</div>}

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

          <div className="mb-3">
            <label className="form-label">Role</label>
            <select
              className="form-select"
              value={role}
              onChange={(event) => setRole(Number(event.target.value))}
            >
              <option value={1}>Student</option>
              <option value={2}>Teacher</option>
            </select>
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
