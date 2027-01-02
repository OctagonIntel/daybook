// Lets the app open without a connection. Always prefers the newest version when online.
const CACHE = 'daybook-app';
const FILES = ['./', 'style.css', 'privacy.html', 'terms.html', 'app.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'foods.json', ...['app', 'core', 'cloud', 'config', 'looks', 'topics', 'toss', 'tricks', 'settings-page', 'pal', 'bao-art', 'pull', 'smalltalk', 'blend', 'dates', 'find-all', 'talk', 'remind-plan', 'reminders', 'safekeeping', 'bin', 'cycle-math', 'sleep', 'sharing', 'note-doc', 'note-pad', 'note-blocks', 'pictures', 'drawing', 'shelf', 'account', 'account-parts', 'self-service', 'shared-pics', 'reset', 'welcome', 'way-in', 'care', 'plan-share', 'plan-dates', 'event-sheet', 'tints', 'pickers', 'drag', 'ics', 'google', 'week', 'occasion'].map(m => `js/${m}.js`),
  ...['rating', 'plans', 'meals', 'goals', 'goal-timeline', 'journeys', 'bao', 'training', 'food', 'food-text', 'food-library', 'chart', 'insights', 'study', 'study-clock', 'chat', 'room', 'memories', 'recipes', 'starters', 'meal-plan', 'search', 'memory', 'memory-read', 'cycle', 'shared', 'notes', 'care-day'].map(m => `js/modules/${m}.js`)];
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

// Reminders. The server sends { title, body, view, tag }, readable only by this browser. The tag starts with what kind it is,
// which decides the picture (drawn by tools/pictures.mjs) and the buttons. Phones that don't show buttons or wide pictures skip them.
const LOOKS = {
  plan: { buttons: [['done', 'Done'], ['later', 'In an hour']] },
  soon: { as: 'plan', buttons: [['later', 'In an hour'], ['open', 'Open']] },
  ahead: { as: 'plan', buttons: [['later', 'In an hour'], ['open', 'Open']] },
  note: { as: 'copy', buttons: [['later', 'In an hour'], ['open', 'Open']] },
  cook: { as: 'hello', buttons: [['later', 'In an hour'], ['open', 'Open']] },
  morning: { wide: true, buttons: [['open', 'See my day']] },
  step: { wide: true, buttons: [['done', 'Done'], ['later', 'In an hour']] },
  checkin: { wide: true, buttons: [['start', 'Let’s go']] },
  rate: { buttons: [['good', 'Good'], ['rough', 'Rough']] },
  study: { wide: true, buttons: [['start', 'Start 25 min']] },
  training: { wide: true, buttons: [['open', 'Log it']] },
  copy: { buttons: [['open', 'Open settings']] },
  cycle: { as: 'hello', buttons: [['open', 'Open']] },
  fertile: { as: 'hello', buttons: [['open', 'Open']] },
  shared: { as: 'hello', buttons: [['open', 'Show me']] },
  meds: { as: 'hello', buttons: [['open', 'Open']] },
  test: { as: 'hello', wide: true, buttons: [['open', 'Hello, you']] },
};
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { /* an empty message still has to show something */ }
  const tag = m.tag || 'daybook', kind = tag.split(':')[0], look = LOOKS[kind] || {}, picture = look.as || (LOOKS[kind] ? kind : 'hello');
  e.waitUntil((async () => {
    // Yesterday's list or nudge is no use once today's arrives.
    if (!['plan', 'soon', 'note', 'step', 'shared'].includes(kind)) for (const old of await self.registration.getNotifications()) if (old.tag !== tag && old.tag.split(':')[0] === kind) old.close();
    await self.registration.showNotification(m.title || 'Little Dumpling', {
      body: m.body || '', tag, icon: `notes/${picture}.png`, badge: 'notes/badge.png', ...(look.wide ? { image: `notes/wide-${picture}.png` } : {}),
      actions: (look.buttons || []).map(([action, title]) => ({ action, title })), vibrate: [40, 60, 40], data: { view: m.view || 'calendar' },
    });
    await iconNumber();
  })());
});
// The number on the icon, from what the app counted for today when it was last open.
async function iconNumber() {
  try {
    const d = new Date(), today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'), left = await (await (await caches.open(CACHE)).match('left'))?.json(), n = left?.[today] || 0;
    await (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.());
  } catch { /* this device shows no number */ }
}
// A button is left as a note for the app, which does the work once it is open and signed in. It stays on this device.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const view = e.notification.data?.view || 'calendar', act = e.action || (['shared', 'notes'].includes(view) ? 'show' : ''); // a shared thing or a note opens itself, button or not
  e.waitUntil((async () => {
    if (act && (act !== 'open' || ['shared', 'notes'].includes(view))) await (await caches.open(CACHE)).put('tapped', new Response(JSON.stringify({ act, tag: e.notification.tag, title: e.notification.title, body: e.notification.body, view, at: Date.now() })));
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); open.postMessage({ view }); } else await self.clients.openWindow('./?view=' + encodeURIComponent(view));
  })());
});
