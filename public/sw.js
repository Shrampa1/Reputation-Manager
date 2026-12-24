// Reputation Engine service worker: makes the app installable and gives it an offline page.
//
// - Pages: always fetched from the network (so a deploy shows at once); offline -> /offline.html.
// - /assets/* (Vite's hashed files, which never change): cached after the first load, so the app
//   opens fast and keeps working on a flaky connection.
// - Everything else (Supabase, functions, other sites, uploads) is left alone: never cached.
// A new version waits until the app asks it to take over (the "Reload" button), so a page that is
// open is never switched under someone's feet.
const VERSION = 're-v1';
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [SHELL, ASSETS];
    for (const name of await caches.keys()) if (!keep.includes(name)) await caches.delete(name);
    // keep the asset cache small: the newest 120 files
    const c = await caches.open(ASSETS);
    const keys = await c.keys();
    for (const k of keys.slice(0, Math.max(0, keys.length - 120))) await c.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(ASSETS).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    })());
  }
});
