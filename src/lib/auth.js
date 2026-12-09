import { cookies } from 'next/headers';
import { API_URL } from './api';

export const TOKEN_COOKIE = 'flowedu_token';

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
