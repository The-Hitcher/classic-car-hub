/* Classic Car Hub — service worker
 * Strategy:
 *   - data.json:  network-first  (so edits show up as soon as you redeploy)
 *   - everything else: cache-first (instant launch, offline-capable)
 *   - bump CACHE_NAME when you change static assets to force a fresh cache.
 */

const CACHE_NAME = 'cch-v1';

const PRECACHE_URLS = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'data.json',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-512-maskable.png',
  'icons/apple-touch-icon.png',
  'hero.jpg',
  'hero-mobile.jpg',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/leaflet.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(names => Promise.all(
      names.filter(n => n !== CACHE_NAME).map(n => caches.delete(n))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // let cross-origin (tiles, search redirects) pass through

  // Network-first for content data so edits to data.json show immediately
  // when online; the cache is the offline fallback.
  if (url.pathname.endsWith('/data.json')) {
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for static app shell + icons + photos + Leaflet vendor.
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
        }
        return res;
      }).catch(() => {
        // Offline & uncached — for top-level navigations, return the app shell.
        if (req.mode === 'navigate') return caches.match('index.html');
      });
    })
  );
});
