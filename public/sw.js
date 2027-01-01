// Lets the app open without a connection. Always prefers the newest version when online.
const CACHE = 'daybook-app';
const FILES = ['./', 'style.css', 'app.webmanifest', 'icon-192.png', 'icon-512.png', 'foods.json', ...['app', 'core', 'cloud', 'config', 'looks', 'settings-page', 'pal', 'dates', 'talk', 'remind-plan', 'reminders'].map(m => `js/${m}.js`),
  ...['rating', 'plans', 'meals', 'goals', 'goal-timeline', 'journeys', 'bao', 'training', 'food', 'food-text', 'food-library', 'chart', 'insights', 'study', 'study-clock', 'chat'].map(m => `js/modules/${m}.js`)];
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

// Reminders. The server sends { title, body, view, tag }, readable only by this browser.
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { /* an empty message still has to show something */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Daybook', { body: m.body || '', tag: m.tag || 'daybook', icon: 'icon-192.png', data: { view: m.view || 'calendar' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const view = e.notification.data?.view || 'calendar';
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); open.postMessage({ view }); } else await self.clients.openWindow('./?view=' + encodeURIComponent(view));
  })());
});
