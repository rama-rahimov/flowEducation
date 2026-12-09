export async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message ?? data.error ?? 'Request failed');
  }

  return data;
}

export function postJson(path, body) {
  return apiRequest(path, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  });
}

export function patchJson(path, body) {
  return apiRequest(path, {
    method: 'PATCH',
    body: JSON.stringify(body ?? {}),
  });
}

export function deleteJson(path) {
  return apiRequest(path, {
    method: 'DELETE',
  });
}
