// Break Through — offline support. Deploy next to index.html.
// The page is network-first, so updates show up as soon as you're online.
// Fonts and the pinned Supabase library are cache-first: their URLs change when they do.
// API calls (Supabase, Merriam-Webster, Datamuse) and the storm audio are never cached.
const CACHE = 'breakthrough-v1';
const STATIC_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net']);
const PAGE = './';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(PAGE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      // Other apps on the same github.io address share this storage: only touch our own caches.
      .then(keys => Promise.all(keys.filter(k => k.startsWith('breakthrough-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') e.respondWith(page(e));
  else if (STATIC_HOSTS.has(new URL(request.url).hostname)) e.respondWith(cacheFirst(e));
});

// Falls back to the saved page when offline, or when the network takes over 4 seconds.
async function page(e) {
  const cache = await caches.open(CACHE);
  const network = fetch(e.request).then(res => {
    if (res.ok) e.waitUntil(cache.put(PAGE, res.clone()));
    return res;
  });
  network.catch(() => {});
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 4000));
  try { return await Promise.race([network, timeout]); }
  catch { return (await cache.match(PAGE)) || network; }
}

async function cacheFirst(e) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(e.request);
  if (hit) return hit;
  const res = await fetch(e.request);
  if (res.ok || res.type === 'opaque') e.waitUntil(cache.put(e.request, res.clone()));
  return res;
}
