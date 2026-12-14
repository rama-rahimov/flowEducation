import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/api';
import { TOKEN_COOKIE, clearSessionCookies } from '@/lib/session';

/** Signs out every device of the user, this browser included. */
export async function POST(request) {
  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  let upstream;
  try {
    upstream = await fetch(`${API_URL}/api/auth/logout-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'API unavailable' }, { status: 502 });
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) return NextResponse.json(data, { status: upstream.status });

  const response = NextResponse.json(data);
  clearSessionCookies(response.cookies);
  return response;
}
