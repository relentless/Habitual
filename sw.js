/* Offline support (shared; don't edit per app). The network is tried first, so a pushed change shows the next time
   the app is opened. With no connection, or one slower than WAIT, the cached copy is used. User data is never cached here. */
importScripts('config.js');
const PREFIX = `${APP.slug}-files-`, CACHE = PREFIX + 'v1', WAIT = 2500;

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(APP.files.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));

/* Every app on the same github.io address shares one cache list, so only remove our own. */
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? self.registration.scope : url.origin + url.pathname;
  const fresh = fetch(key, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(key);
    if (!hit) return fresh;
    const r = await Promise.race([fresh.catch(() => null), new Promise(done => setTimeout(done, WAIT))]);
    return r?.ok ? r : hit;
  })());
});
