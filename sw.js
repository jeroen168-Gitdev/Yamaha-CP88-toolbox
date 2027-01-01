// Netwerk eerst, zodat updates direct binnenkomen; zonder netwerk uit de cache.
const CACHE = 'cp88-0.2';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'protocol.js', 'demo.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'lato-latin-400-normal.woff2', 'lato-latin-700-normal.woff2', 'lato-latin-900-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('cp88-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
