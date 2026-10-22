/* Lote 7.1 · Garciloga service worker.
 * Privacy first: never caches pages or API responses (they can hold a person's data), only hashed
 * static assets, icons and a logged-out offline page fetched without cookies. */
const VERSION = 'v1';
const SHELL = `garciloga-shell-${VERSION}`;
const ASSETS = `garciloga-assets-${VERSION}`;
const OFFLINE_URL = '/offline';
const ICONS = ['/icon-192.png', '/icon-512.png', '/icon-maskable-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // credentials: 'omit' guarantees the cached offline page is the logged-out version.
    await cache.put(OFFLINE_URL, await fetch(new Request(OFFLINE_URL, { credentials: 'omit', cache: 'reload' })));
    await cache.addAll(ICONS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL, ASSETS]);
    for (const key of await caches.keys()) if (key.startsWith('garciloga-') && !keep.has(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

const isStaticAsset = url => url.pathname.startsWith('/_next/static/') || ICONS.includes(url.pathname);

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    // Network only for pages; the offline page is the single fallback.
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL, { cacheName: SHELL })) || Response.error()));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { cacheName: ASSETS }) || await caches.match(request, { cacheName: SHELL });
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') (await caches.open(ASSETS)).put(request, response.clone());
      return response;
    })());
  }
});
