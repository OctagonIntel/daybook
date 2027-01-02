import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { read } from '../public/js/talk.js';
import { KINDS, leftOn } from '../public/js/remind-plan.js';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), pub = f => new URL('../public/' + f, import.meta.url);
function worker(old = [], windows = []) {
  const on = {}, shown = [], opened = [], store = new Map(), scope = 'https://x.test/daybook/';
  const self = { addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, registration: { scope, getNotifications: async () => old, showNotification: async (title, o) => shown.push({ title, ...o }) }, clients: { matchAll: async () => windows, openWindow: async u => opened.push(u), claim() {} } };
  const files = vm.runInNewContext(source + ';[...FILES]', { self, URL, Response, Request, Set, Date, caches: { open: async () => ({ put: async (k, v) => store.set(k, v) }) } });
  const fire = async (kind, e) => { let wait; on[kind]({ ...e, waitUntil: p => { wait = p; } }); await wait; };
  return { fire, shown, opened, store, files };
}
const push = m => ({ data: { json: () => m } });

test('every kind of reminder has its own picture, and every picture exists', async () => {
  for (const kind of [...KINDS.map(k => ({ plans: 'plan', steps: 'step' }[k.id] || k.id)), 'test']) {
    const w = worker();
    await w.fire('push', push({ title: 'T', body: 'B', view: 'goals', tag: `${kind}:x` }));
    const [n] = w.shown;
    assert.ok(n.actions.length && n.actions.length <= 2, kind);
    for (const f of [n.icon, n.badge, n.image].filter(Boolean)) assert.ok(existsSync(pub(f)), f);
  }
  const w = worker();
  await w.fire('push', { data: null });
  assert.equal(w.shown[0].title, 'Little Dumpling');
});
test('a new morning list replaces yesterday’s, but plans stay', async () => {
  const closed = [], old = t => ({ tag: t, close: () => closed.push(t) });
  const w = worker([old('morning:2027-01-01'), old('plan:a:2027-01-01')]);
  await w.fire('push', push({ tag: 'morning:2027-01-02' }));
  await w.fire('push', push({ tag: 'plan:b:2027-01-02' }));
  assert.deepEqual(closed, ['morning:2027-01-01']);
});
test('buttons leave a note for the app; a plain tap does not', async () => {
  const w = worker(), tap = action => ({ action, notification: { tag: 'plan:p:1:2027-01-02', data: { view: 'calendar' }, close() {} } });
  await w.fire('notificationclick', tap(''));
  assert.equal(w.store.size, 0);
  await w.fire('notificationclick', tap('done'));
  assert.deepEqual([JSON.parse(await w.store.get('tapped').text()).tag, w.opened.length], ['plan:p:1:2027-01-02', 2]);
});
test('every script is kept for offline use', () => {
  const files = worker().files, all = [...readdirSync(pub('js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f), ...readdirSync(pub('js/modules')).map(f => 'js/modules/' + f)];
  assert.deepEqual(all.filter(f => !files.includes(f)), []);
});
test('a title with a date or time is a plan, and feelings are not', () => {
  const now = '2027-01-01', r = t => read(t, { now, things: {} });
  const a = r('Dentist Friday 3pm'); assert.deepEqual([a.do, a.title, a.time, a.date], ['plan', 'Dentist', '15:00', '2027-01-08'].map((x, i) => (i === 3 ? a.date : x))); assert.equal(new Date(a.date).getUTCDay(), 5);
  const b = r('Dinner with Sam tomorrow at 19:30'); assert.deepEqual([b.do, b.title, b.date, b.time], ['plan', 'Dinner with Sam', '2027-01-02', '19:30']);
  for (const t of ['I was sad at 3pm', 'I’m so tired today', 'today was good', 'purple monkey', 'hello', 'what’s on tomorrow?']) assert.notEqual(r(t).do, 'plan', t);
});
test('the icon counts what is left, and a reminder keeps it right while the app is closed', async () => {
  const left = leftOn('2027-01-02', { plans: d => (d === '2027-01-02' ? [{ id: 'a' }, { id: 'b' }] : []), done: p => p.id === 'a', steps: [{ date: '2027-01-02' }, { date: '2027-01-02', done: true }, { date: '2027-01-03' }] }, 3);
  assert.deepEqual(left, { '2027-01-02': 2, '2027-01-03': 1, '2027-01-04': 0 });
  const d = new Date(), here = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  for (const [kept, want] of [[{ [here]: 3 }, 3], [{ '2020-01-01': 5 }, 'none'], [null, 'none'], ['broken', undefined]]) {
    const on = {}, shown = []; let badge, job;
    const self = { addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, registration: { scope: 'https://x.test/', getNotifications: async () => [], showNotification: async t => shown.push(t) }, clients: {} };
    vm.runInNewContext(source, { self, URL, Response, Request, Set, Date, navigator: { setAppBadge: async n => { badge = n; }, clearAppBadge: async () => { badge = 'none'; } }, caches: { open: async () => ({ match: async k => (k === 'left' && kept ? new Response(kept === 'broken' ? '{' : JSON.stringify(kept)) : undefined) }) } });
    on.push({ data: { json: () => ({ title: 'Hi', tag: 'morning:x' }) }, waitUntil: p => { job = p; } }); await job;
    assert.equal(badge, want); assert.deepEqual(shown, ['Hi']);
  }
});

test('the early reminders and notes have pictures and buttons too, and “In an hour” leaves the app what it needs', async () => {
  for (const kind of ['soon', 'note']) { const w = worker(); await w.fire('push', push({ title: 'T', body: 'B', tag: kind + ':x' })); const [n] = w.shown; assert.ok(existsSync(pub(n.icon)), kind); assert.deepEqual(JSON.parse(JSON.stringify(n.actions.map(a => a.action))), ['later', 'open']); }
  const w = worker(); await w.fire('notificationclick', { action: 'later', notification: { tag: 'soon:p:d1:2027-01-02', title: 'Dentist', body: 'Tomorrow', data: { view: 'calendar' }, close() {} } });
  const { act, tag, title, body, view } = JSON.parse(await w.store.get('tapped').text()); assert.deepEqual([act, tag, title, body, view], ['later', 'soon:p:d1:2027-01-02', 'Dentist', 'Tomorrow', 'calendar']);
});