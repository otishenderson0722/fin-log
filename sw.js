// Keeps a copy of the app and the latest Dolphins data so it opens without a connection. The journal isn't stored here.
const CACHE = 'finlog-v1';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/logic.js', 'js/store.js', 'js/map.js', 'data/dolphins.json',
  'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2', 'fonts/barlow-condensed-700.woff2', 'icons/icon-180.png', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('finlog-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const saved = async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('./') : undefined);
  const fresh = fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  });
  // On a weak signal, use the saved copy after 4 seconds instead of leaving a blank screen.
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(saved).then(r => r || fresh);
  e.respondWith(Promise.race([fresh, slow]).catch(async () => (await saved()) || Response.error()));
});
