import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/api';
import { REFRESH_COOKIE, clearSessionCookies } from '@/lib/session';

/** Signs out this browser: the API revokes its refresh token, the cookies are cleared. */
export async function POST(request) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  if (refreshToken) {
    await fetch(`${API_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    }).catch(() => undefined);
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookies(response.cookies);
  return response;
}
