importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');
importScripts('./firebase-config.js');

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

// ==========================================
// PWA CACHING LOGIC
// ==========================================
const CACHE_NAME = 'ppam-schedule-v32';
const ASSETS = [
  './',
  './legacy.html',
  './style.css',
  './app-legacy.js',
  './icon.png',
  './icon-512.png',
  './firebase-config.js',
  './empezar.html',
  './tutorials.js',
  './index.html',
  './admin.html',
  './app.js',
  './app-admin.js',
  './manifest.json'
];

// Install: Cache core assets
self.addEventListener('install', (e) => {
  self.skipWaiting(); // Force this SW to become active immediately
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

// Activate: Clean up old caches
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[ServiceWorker] Removing old cache', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Network First for HTML/JS/CSS so new deploys show immediately, Cache First for static media
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.headers.has('range')) return;

  const url = new URL(e.request.url);
  const isSameOrigin = url.origin === self.location.origin;
  if (!isSameOrigin) return;

  const isCodeAsset = /\.(html|js|css)$/i.test(url.pathname);

  if (e.request.mode === 'navigate' || isCodeAsset) {
    e.respondWith(
      fetch(e.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(e.request, { ignoreSearch: true }).then((cachedResponse) => {
            if (cachedResponse) return cachedResponse;
            if (e.request.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return new Response('', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // Images, icons, and other static assets: Cache first, then Network
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(e.request);
    })
  );
});
