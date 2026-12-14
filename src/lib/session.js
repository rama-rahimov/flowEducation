import { API_URL } from './api';

/**
 * Session cookies. Both are httpOnly, so page scripts never see a token.
 * - flowedu_token: access token (JWT, 15 minutes), sent to the API as Bearer.
 * - flowedu_refresh: refresh token (30 days, rotated on every use).
 * The browser only talks to this Next.js origin, so SameSite=Lax fits: the
 * cookies are sent on normal navigation (also from an email link) but not on
 * cross-site POSTs. Secure in production (HTTPS on Render).
 */
export const TOKEN_COOKIE = 'flowedu_token';
export const REFRESH_COOKIE = 'flowedu_refresh';

const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;
/** Refresh a little before the access token expires, so a request never races it. */
const REFRESH_MARGIN_MS = 60 * 1000;

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

function secondsUntil(isoDate, fallback) {
  const ms = isoDate ? new Date(isoDate).getTime() - Date.now() : NaN;
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : fallback;
}

/** Writes the tokens of an API auth response (login, register, refresh) to cookies. */
export function setSessionCookies(cookies, data) {
  cookies.set(TOKEN_COOKIE, data.accessToken, cookieOptions(secondsUntil(data.accessExpiresAt, ACCESS_MAX_AGE)));
  // During the rotation grace window the API returns no new refresh token: keep the cookie.
  if (data.refreshToken) {
    cookies.set(
      REFRESH_COOKIE,
      data.refreshToken,
      cookieOptions(secondsUntil(data.refreshExpiresAt, REFRESH_MAX_AGE)),
    );
  }
}

export function clearSessionCookies(cookies) {
  cookies.set(TOKEN_COOKIE, '', cookieOptions(0));
  cookies.set(REFRESH_COOKIE, '', cookieOptions(0));
}

/** Headers the API uses for rate limits and the "signed-in devices" list. */
export function clientHeaders(request) {
  const headers = {};
  const agent = request.headers.get('user-agent');
  const forwarded = request.headers.get('x-forwarded-for');
  if (agent) headers['User-Agent'] = agent;
  if (forwarded) headers['X-Forwarded-For'] = forwarded;
  return headers;
}

/** True when the access token is missing, unreadable or expires within a minute. */
export function accessTokenNeedsRefresh(token) {
  if (!token) return true;
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return !payload.exp || payload.exp * 1000 - Date.now() < REFRESH_MARGIN_MS;
  } catch {
    return true;
  }
}

/**
 * One refresh per refresh token, shared by all requests that arrive together
 * (a page load fires many): otherwise each would rotate the same token. The
 * result is kept briefly so requests still carrying the old cookie get it too.
 */
const inflight = new Map();
const SHARE_RESULT_MS = 20 * 1000;

export function refreshSession(refreshToken, headers = {}) {
  const now = Date.now();
  for (const [key, entry] of inflight) if (entry.until < now) inflight.delete(key);

  const cached = inflight.get(refreshToken);
  if (cached) return cached.promise;

  const promise = (async () => {
    try {
      const upstream = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      const data = await upstream.json().catch(() => ({}));
      if (upstream.ok && data.accessToken) return { ok: true, data };
      // 400/401: the refresh token is invalid, expired or revoked: the session is over.
      return { ok: false, status: upstream.status, ended: upstream.status === 401 || upstream.status === 400 };
    } catch {
      // API unreachable: keep the cookies and try again on the next request.
      return { ok: false, status: 502, ended: false };
    }
  })();

  inflight.set(refreshToken, { promise, until: now + SHARE_RESULT_MS });
  return promise;
}
