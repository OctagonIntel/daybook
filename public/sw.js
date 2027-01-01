// Lets the app open without a connection. Always prefers the newest version when online.
const CACHE = 'daybook-app';
const FILES = ['./', 'style.css', 'app.webmanifest', 'icon-192.png', 'icon-512.png', 'foods.json', ...['app', 'core', 'cloud', 'config', 'looks', 'settings-page', 'vault'].map(m => `js/${m}.js`),
  ...['rating', 'plans', 'meals', 'goals', 'goal-timeline', 'journeys', 'bao', 'training', 'photos', 'food', 'food-text', 'food-library', 'chart', 'insights'].map(m => `js/modules/${m}.js`)];
const URLS = new Set(FILES.map(f => new URL(f, self.registration.scope).href));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !URLS.has(url)) return; // Supabase traffic is never cached here
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (res.ok) { await cache.put(url, res.clone()); return res; }
      return (await cache.match(url)) || res;
    } catch { return (await cache.match(url)) || Response.error(); }
  })());
});
