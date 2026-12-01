/* MetroSearch 3.1 — офлайн-оболочка */

const CACHE = 'metrosearch-v3-9';
const SHELL = [
  './',
  './index.html',
  './app.js',
  './manifest.webmanifest',
  './opensearch.xml',
  './favicon.svg',
  './css/base.css',
  './css/themes.css',
  './css/chrome.css',
  './css/results.css',
  './css/ai.css',
  './css/video.css',
  './css/media.css',
  './css/dash.css',
  './css/ui.css',
  './css/patch.css',
  './css/patch2.css',
  './css/patch3.css',
  './js/state.js',
  './js/util.js',
  './js/profanity.js',
  './js/themes.js',
  './js/sources.js',
  './js/sources-media.js',
  './js/feeds.js',
  './js/sports.js',
  './js/videos.js',
  './js/history.js',
  './js/pwa.js',
  './js/share.js',
  './js/ai.js',
  './js/extras.js',
  './js/eggs.js',
  './js/searchbar.js',
  './js/view-common.js',
  './js/view-web.js',
  './js/view-images.js',
  './js/view-video.js',
  './js/view-news.js',
  './js/view-maps.js',
  './js/view-wiki.js',
  './js/dash.js',
  './js/suggest.js',
  './js/router.js',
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

  // Страницы — сначала из сети: после обновления сайта правки видны сразу.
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
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html'))),
    );
    return;
  }

  // Картинки и шрифты — из кэша (они не меняются), остальное (скрипты, стили,
  // данные) — сначала из сети: иначе после обновления сайта браузер продолжает
  // отдавать старые файлы, и правки «не загружаются».
  const fromCacheFirst = /\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(url.pathname);

  if (fromCacheFirst) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              if (response && response.ok) {
                const copy = response.clone();
                caches.open(CACHE).then((cache) => cache.put(request, copy));
              }
              return response;
            })
            .catch(() => caches.match('./index.html')),
      ),
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((hit) => hit || caches.match('./index.html')),
      ),
  );
});
