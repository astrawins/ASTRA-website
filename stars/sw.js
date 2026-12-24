// Astra Stars: service worker για εγκατάσταση ως εφαρμογή. Δίκτυο πρώτα· αντίγραφο του κελύφους για όταν πέφτει το ίντερνετ.
const C = 'stars-shell-v2';
const SHELL = ['/stars/', '/stars/styles.css', '/stars/theme.css', '/stars/app.js', '/stars/theme.js', '/stars/config.js', '/stars/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/stars/') || u.pathname.startsWith('/stars/r/')) return;
  e.respondWith(fetch(e.request).then((res) => { const copy = res.clone(); caches.open(C).then((c) => c.put(e.request, copy)); return res; }).catch(() => caches.match(e.request)));
});
