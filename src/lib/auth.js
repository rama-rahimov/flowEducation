import { cookies } from 'next/headers';
import { API_URL } from './api';
import { TOKEN_COOKIE } from './session';

export { REFRESH_COOKIE, TOKEN_COOKIE } from './session';

/**
 * The signed-in user for server components. An expired access token was already
 * renewed by src/proxy.js before rendering, so the cookie here is fresh.
 */
export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(TOKEN_COOKIE)?.value;

  if (!token) return null;

  try {
    const response = await fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (!response.ok) return null;

    return response.json();
  } catch {
    return null;
  }
}
