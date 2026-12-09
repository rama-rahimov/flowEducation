import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/api';
import { TOKEN_COOKIE } from '@/lib/auth';

// Streaming proxy for /api/media/*: unlike the generic JSON proxy it passes
// multipart uploads, byte ranges (video seeking) and storage redirects through
// untouched, without buffering large files in memory.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const REQUEST_HEADERS = ['content-type', 'content-length', 'range', 'if-none-match', 'if-modified-since'];
const RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'cache-control',
  'etag',
  'last-modified',
  'location',
  'x-content-type-options',
];

async function proxy(request, context) {
  const { path } = await context.params;
  const target = `${API_URL}/api/media/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;
  const token = request.cookies.get(TOKEN_COOKIE)?.value;

  const headers = new Headers();
  REQUEST_HEADERS.forEach((name) => {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  });
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  let upstream;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      duplex: hasBody ? 'half' : undefined,
      redirect: 'manual',
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'The media service is not reachable.' }, { status: 502 });
  }

  const responseHeaders = new Headers();
  RESPONSE_HEADERS.forEach((name) => {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  });

  return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
