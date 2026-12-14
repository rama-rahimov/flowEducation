import { NextResponse } from 'next/server';
import {
  REFRESH_COOKIE,
  TOKEN_COOKIE,
  accessTokenNeedsRefresh,
  clearSessionCookies,
  clientHeaders,
  refreshSession,
  setSessionCookies,
} from '@/lib/session';

// These handle the session cookies themselves.
const SKIP = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/logout', '/api/auth/refresh']);

/**
 * Keeps the user signed in: before any page, API call or socket request, an
 * access token that is missing or about to expire is renewed with the refresh
 * token. The new cookies go both to the browser and to this very request, so
 * server components and the API proxy already use the fresh token.
 * A refresh that fails with 401 ends the session (cookies cleared, no retry
 * loop); a network error leaves the cookies for the next request.
 */
export async function proxy(request) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken || SKIP.has(request.nextUrl.pathname)) return NextResponse.next();
  if (!accessTokenNeedsRefresh(request.cookies.get(TOKEN_COOKIE)?.value)) return NextResponse.next();

  const result = await refreshSession(refreshToken, clientHeaders(request));

  if (result.ok) {
    request.cookies.set(TOKEN_COOKIE, result.data.accessToken);
    if (result.data.refreshToken) request.cookies.set(REFRESH_COOKIE, result.data.refreshToken);
    const response = NextResponse.next({ request: { headers: request.headers } });
    setSessionCookies(response.cookies, result.data);
    return response;
  }

  if (result.ended) {
    request.cookies.delete(TOKEN_COOKIE);
    request.cookies.delete(REFRESH_COOKIE);
    const response = NextResponse.next({ request: { headers: request.headers } });
    clearSessionCookies(response.cookies);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
