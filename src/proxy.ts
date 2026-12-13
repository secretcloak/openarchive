import { NextResponse, type NextRequest } from 'next/server';
import { accessFor } from '@/lib/access';

/**
 * Runs before every page request:
 * 1. Builds a strict Content Security Policy with a fresh nonce (NFR-10, NFR-12).
 * 2. Sends visitors without a session cookie to the log-in page for non-public pages (FR-03).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Item files and archived pages carry their own, stricter headers (see their route handlers)
  if (/^\/items\/[^/]+\/(file|download)$/.test(pathname) || pathname.startsWith('/replay/')) return NextResponse.next();
  const hasSession = request.cookies.has('oa_session') || request.cookies.has('__Host-oa_session');

  if (accessFor(pathname) !== 'public' && !hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const isHttps = (process.env.APP_URL ?? '').startsWith('https://');
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${isDev ? " 'unsafe-inline'" : ` 'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('x-pathname', pathname + search);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  if (isHttps) {
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|icon.svg|icons/|sw.js|manifest.webmanifest|healthz|robots.txt|sitemap.xml).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
