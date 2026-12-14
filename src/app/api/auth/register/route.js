import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/api';
import { clientHeaders, setSessionCookies } from '@/lib/session';

/** Teacher sign-up signs in at once: the API returns an access + refresh token pair, stored in httpOnly cookies. */
export async function POST(request) {
  try {
    const body = await request.json();

    const upstream = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientHeaders(request) },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return NextResponse.json(data, { status: upstream.status });
    }

    const response = NextResponse.json({ user: data.user });
    setSessionCookies(response.cookies, data);
    return response;
  } catch {
    return NextResponse.json({ message: 'API unavailable' }, { status: 502 });
  }
}
