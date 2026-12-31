const APP_CACHE = 'fritech-pdf-app-v2-20';
const IMG_CACHE = 'fritech-pdf-images-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './data.js',
  './stepcraft-data.js',
  './sync-adapter.js',
  './cloud-config.js',
  './supabase-adapter.js',
  './manifest.webmanifest',
  './assets/fritech-logo-mark.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/stepcraft-d300.jpg',
  './assets/stepcraft-dseries.jpg',
  './assets/stepcraft-m500.jpg',
  './assets/stepcraft-m1000.jpg',
  './assets/stepcraft-m1400.jpg',
  './assets/Laguna Smartshop.jpg',
  './assets/sn-3020-fiber.jpg',
  './assets/lxshow-lx1390m.jpg',
  './assets/xtool-p2s.webp',
  './assets/xtool-f2-ultra-uv.webp',
  './assets/hl-5040.jpg',
  './assets/fritech-fx6.jpg',
  './assets/fritech-vmc850.jpg',
  './assets/fonts/fonts.css',
  './assets/fonts/font-1.woff2',
  './assets/fonts/font-2.woff2',
  './assets/fonts/font-3.woff2',
  './assets/fonts/font-4.woff2',
  './assets/fonts/font-5.woff2',
  './assets/fonts/font-6.woff2',
  './assets/fonts/font-7.woff2',
  './assets/fonts/font-8.woff2',
  './assets/fonts/font-9.woff2',
  './assets/vendor/html2pdf.bundle.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== IMG_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Same-origin: network-first for HTML navigations so updates apply immediately on refresh,
  // cache-first for static assets/fonts/scripts for fast offline app shell
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(APP_CACHE).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
      );
      return;
    }

    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(APP_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  // External machine images (e.g. fritech.co.il): network-first, runtime cache, offline fallback
  if (req.destination === 'image' || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(IMG_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('./assets/fritech-logo-mark.png'))
        )
    );
  }
});
