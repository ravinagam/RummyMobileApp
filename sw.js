'use strict';
const CACHE = 'rummy-v7';
const SHELL = ['/', '/index.html', '/style.css', '/app.js', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-192.png', '/icon-maskable-512.png', '/manifest.json', '/screenshot-home.png', '/screenshot-game.png'];

// Files that must always be fresh — use network-first for these
const APP_SHELL = ['/', '/index.html', '/style.css', '/app.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => {
        // Tell all open tabs to reload so they get the new app files
        return self.clients.matchAll({ type: 'window' }).then(clients => {
          clients.forEach(client => client.postMessage({ type: 'SW_UPDATED' }));
        });
      })
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (!e.request.url.startsWith(self.location.origin)) return;

  const pathname = new URL(e.request.url).pathname;

  if (APP_SHELL.includes(pathname)) {
    // Network-first: bypass HTTP cache to always get the latest version.
    // Deliberately no cache-fallback here — html/css/js are mutually version-dependent,
    // and silently falling back to a stale cached copy of just ONE of them (because that
    // one request happened to fail on a flaky connection) can leave a device running a
    // mismatched combination of shell files, which showed up as the app "misbehaving" for
    // some users. A real network failure should surface as a real (retryable) failure.
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then(resp => {
      if (resp.ok) caches.open(CACHE).then(c => c.put(e.request, resp.clone()));
      return resp;
    }));
  } else {
    // Cache-first for static assets (icons, manifest, screenshots)
    e.respondWith(
      caches.match(e.request).then(cached => {
        const fresh = fetch(e.request).then(resp => {
          if (resp.ok) caches.open(CACHE).then(c => c.put(e.request, resp.clone()));
          return resp;
        });
        return cached || fresh;
      })
    );
  }
});
