// Offline support for the hosted web version. The build fills in the two
// placeholders (see vite.config.ts), so every release has its own cache and the
// browser notices that this file changed.
const PREFIX = 'temple-pinball-';
const CACHE = PREFIX + '__VERSION__';
const ASSETS = __ASSETS__;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      // "reload" skips the HTTP cache, so a release never stores stale files.
      .then((c) => c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      // Other apps can share this origin: only remove our own old versions.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    // Page: newest version first, the saved copy when offline. "no-cache" makes
    // the browser check with the server, so its own HTTP cache can't return the
    // previous release's page.
    e.respondWith(fetch(request, { cache: 'no-cache' }).catch(() => caches.open(CACHE).then((c) => c.match('./', { ignoreVary: true }))));
    return;
  }
  // Files: only what this release installed; everything else goes to the network.
  // ignoreVary: they are plain files, the same for every request.
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(request, { ignoreVary: true })) ?? fetch(request)));
});
