const CACHE_NAME = 'life-os-v25';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/firebase-config.js',
  './js/firebase.js',
  './js/schedule.js',
  './js/ui.js',
  './js/db.js',
  './js/ai.js',
  './js/ai-ui.js',
  './js/move-ai.js',
  './js/exercise-picker.js',
  './js/kitchen-add.js',
  './js/routines-starter.js',
  './js/program-data.js',
  './js/kitchen-starter.js',
  './js/common-foods.js',
  './js/food-picker.js',
  './js/ingredient-picker.js',
  './js/app.js',
  './js/views/home.js',
  './js/views/clean.js',
  './js/views/life.js',
  './js/views/move.js',
  './js/views/meals.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
