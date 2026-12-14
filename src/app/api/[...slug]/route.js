import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/api';
import { TOKEN_COOKIE, clientHeaders } from '@/lib/session';

async function proxy(request, context) {
  const { slug } = await context.params;
  const path = slug.join('/');
  const query = request.nextUrl.search;
  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  const method = request.method;
  const body = method === 'GET' || method === 'HEAD' ? undefined : await request.text();

  const upstream = await fetch(`${API_URL}/api/${path}${query}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      // Client address and browser, for the API's rate limits and session list.
      ...clientHeaders(request),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body,
    cache: 'no-store',
  });

  const text = await upstream.text();

  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
    },
  });
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
