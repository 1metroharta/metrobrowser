/* Metrobrowser — офлайн-оболочка сайта и стартовой страницы */

const CACHE = 'metrobrowser-site-b1.5.3.10';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './styles.css?v=48',
  './app.js',
  './app.js?v=47',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './hero-a.jpg',
  './hero-b.jpg',
  './start/',
  './start/index.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./start/index.html'))),
    );
    return;
  }

  /* Сначала кэш (мгновенно), затем тихое обновление из сети:
     после выпуска новой версии старые файлы не застревают навсегда. */
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    }),
  );
});
