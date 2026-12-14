let refreshing = null;

/**
 * Renews the session once, shared by all requests that got a 401 at the same time.
 * Normally src/proxy.js renews it before a request even reaches the API; this is
 * the fallback for a token that expired in between.
 */
export function renewSession() {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', cache: 'no-store' })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => {
        refreshing = null;
      }, 1000);
    });
  return refreshing;
}

function send(path, options) {
  return fetch(path, {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
}

export async function apiRequest(path, options = {}) {
  let response = await send(path, options);

  // One retry after renewing the session, never more: no refresh loops.
  if (response.status === 401 && !path.startsWith('/api/auth/') && (await renewSession())) {
    response = await send(path, options);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    const error = new Error(message ?? data.error ?? 'Request failed');
    error.status = response.status;
    error.code = data.code;
    error.retryAfter = data.retryAfter;
    throw error;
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
