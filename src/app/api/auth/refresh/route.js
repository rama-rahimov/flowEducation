import { NextResponse } from 'next/server';
import { REFRESH_COOKIE, clearSessionCookies, clientHeaders, refreshSession, setSessionCookies } from '@/lib/session';

/**
 * Renews the session on demand (client-api calls it once after a 401). Usually
 * src/proxy.js has renewed it already before the request reached the page.
 */
export async function POST(request) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json({ message: 'Your session has ended. Please sign in again.' }, { status: 401 });
  }

  const result = await refreshSession(refreshToken, clientHeaders(request));

  if (result.ok) {
    const response = NextResponse.json({ ok: true });
    setSessionCookies(response.cookies, result.data);
    return response;
  }

  if (result.ended) {
    const response = NextResponse.json(
      { message: 'Your session has ended. Please sign in again.' },
      { status: 401 },
    );
    clearSessionCookies(response.cookies);
    return response;
  }

  return NextResponse.json({ message: 'API unavailable' }, { status: 502 });
}
