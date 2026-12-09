export const API_URL = process.env.API_URL ?? 'http://localhost:3001';

export async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  return { response, data };
}
