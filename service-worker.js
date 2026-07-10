// service-worker.js — simple cache-first PWA service worker
const CACHE_NAME = 'vishnu-tools-cache-v1';
const ASSETS = [
  '/', '/index.html', '/style.css', '/script.js', '/admin.html', '/admin.css', '/admin.js',
  '/manifest.json', '/assets/icons/icon-192.png', '/assets/icons/icon-512.png'
];

self.addEventListener('install', (ev) => {
  self.skipWaiting();
  ev.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).catch(()=>{}));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  // simple strategy: try cache, then network, fallback to offline page
  ev.respondWith(
    caches.match(ev.request).then(cached => {
      if (cached) return cached;
      return fetch(ev.request).then(resp => {
        // optionally cache new requests for future
        if (ev.request.method === 'GET' && resp && resp.status === 200 && resp.type !== 'opaque') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(ev.request, clone));
        }
        return resp;
      }).catch(()=> {
        // fallback for navigation
        if (ev.request.mode === 'navigate') return caches.match('/404.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});