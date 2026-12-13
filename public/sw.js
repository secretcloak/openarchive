/*
 * OpenArchive service worker (FR-31).
 * - Pages always come from the network, so nobody sees stale or someone else's content.
 *   When the network is down, the offline page is shown instead.
 * - Built files under /_next/static have content hashes in their names, so they are
 *   cached on first use and served from the cache after that.
 * Change VERSION to drop old caches.
 */
const VERSION = 'oa-v1';
const OFFLINE_URL = '/offline';

/** Used only if the offline page is not cached yet. */
const fallback = () => new Response(
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>You are offline · OpenArchive</title><body style="font:1rem/1.6 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;text-align:center;background:#faf8f4;color:#18202f">'
  + '<h1>You are offline</h1><p>OpenArchive needs a connection to open this page. Check your Wi-Fi or mobile data, then try again.</p>'
  + '<p><a href="/" style="color:#1d3557">Try again</a></p></body></html>',
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } },
);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const res = await fetch(OFFLINE_URL, { cache: 'reload', credentials: 'omit' });
    // Fail the install if the page could not be fetched: the browser tries again later
    if (!res.ok) throw new Error(`offline page answered ${res.status}`);
    await cache.put(OFFLINE_URL, res.clone());
    // Also keep the stylesheets and icon the offline page needs
    const html = await res.text();
    const assets = [...html.matchAll(/(?:href|src)="(\/(?:_next\/static\/[^"]+\.css|icon\.svg[^"]*))"/g)].map((m) => m[1]);
    await Promise.all(assets.map((a) => cache.add(a).catch(() => {})));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || fallback()));
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname === '/icon.svg' || url.pathname.startsWith('/icons/')) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
      return res;
    })());
  }
});
