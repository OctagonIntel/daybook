// Reminders on this device: permission, the choices in Settings, and keeping the server's list of coming ones up to date.
import { h, ui, all, get, settings, set, link, today, toast, act, can, requestRender, watch } from './core.js';
import { canTick } from './plan-dates.js';
import { remind, user } from './cloud.js';
import { KINDS, setup, schedule, discreet, leftOn } from './remind-plan.js';
import { plansOn, isDone } from './modules/plans.js';
import { medsOn, taken } from './modules/care-day.js';
import { journeys } from './modules/journeys.js';
import { ratingOf } from './modules/rating.js';
import { pointsOn } from './modules/training.js';
import { baoName } from './modules/bao.js';
import { nameNote } from './note-doc.js';
import { outsideFrom } from './google.js';

const HERE = 'daybook-push'; // whose reminders this device shows
const read = () => { try { return localStorage.getItem(HERE) || ''; } catch { return ''; } };
const mark = v => { try { if (v) localStorage.setItem(HERE, v); else localStorage.removeItem(HERE); } catch { /* blocked */ } };
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const onHere = () => able() && !!user() && read() === user().id && Notification.permission === 'granted';
const url64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function makeKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { public: url64(await crypto.subtle.exportKey('raw', pair.publicKey)), private: { kty, crv, x, y, d }, site: location.origin };
}
// Some browsers never get their background part running, and would leave you waiting for good.
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('This browser didn’t start its background part, which reminders need. Reload the page and try again, or use another browser.')), 15000))]);
async function join() {
  const reg = await ready(), key = (await remind('key', {})) || (await remind('key', { fresh: await makeKey() }));
  let sub = await reg.pushManager.getSubscription();
  if (sub && url64(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw(key) });
  await remind('device', { endpoint: sub.endpoint, p256dh: url64(sub.getKey('p256dh')), auth_key: url64(sub.getKey('auth')) });
}
async function turnOn() {
  ui.reminding = true; ui.remindError = ''; requestRender();
  try {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked for Little Dumpling. Allow them in your browser or phone settings, then try again.');
    await join();
    mark(user().id);
    set('settings', { type: 'settings', remindOn: true });
    await upload(true);
    toast('Reminders are on for this device');
  } catch (e) { ui.remindError = e.code === 'PGRST202' ? 'Reminders aren’t set up in the database yet.' : e.name === 'AbortError' ? 'This browser couldn’t reach its notification service. Try again, or use another browser.' : e.message; }
  ui.reminding = false; requestRender();
}
export async function turnOff() {
  if (!read()) return;
  mark('');
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) { await remind('device_off', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } } catch { /* this browser has no background part */ }
  requestRender();
}

document.addEventListener('signed-out', () => { turnOff(); shown = ''; number({}); });

export function coming() {
  const goals = new Map(journeys().filter(g => !g.done).map(g => [g.id, g]));
  const list = schedule({ today: today(), now: Date.now(), saved: settings().remind, what: {
    name: baoName(), plansOn: d => [...(can('plans.add') ? plansOn(d) : []), ...(settings().googleRemind ? outsideFrom(d) : [])], notes: can('notes.list') ? all('note').filter(n => n.date && n.bell).map(n => ({ ...n, title: nameNote(n), time: '' })) : [], meals: d => (act('meals.on', d) || []).filter(m => !m.made && m.title), done: isDone, meds: d => (can('rating.on') ? medsOn(d).filter(m => m.time && !taken(m, d)) : []),
    steps: (act('goals.steps') || []).filter(s => goals.has(s.goal)).map(s => ({ ...s, goalName: goals.get(s.goal).title, ahead: goals.get(s.goal).ahead || '' })), muted: Object.fromEntries([...goals.values()].filter(g => g.quiet).map(g => [g.id, true])),
    rated: d => !!ratingOf(d), studied: d => !can('study.on') || act('study.on', d) > 0, trained: d => !can('training.days') || pointsOn(d) > 0, checked: d => !can('chat.view') || !!act('chat.checked', d), cycle: act('cycle.ahead'),
  } });
  const full = [...list, ...snoozed()].sort((a, b) => a.at.localeCompare(b.at)).slice(0, 200);
  return settings().discreet ? full.map(discreet) : full;
}
// "In an hour" on a notification. It rings once more, unless it was ticked off in the meantime.
const snoozed = () => (get('snooze')?.list || []).filter(x => { if (Date.parse(x.at) <= Date.now()) return false; const [kind, ...rest] = x.id.split(':'), id = rest.slice(0, kind === 'soon' ? -2 : -1).join(':'); return kind === 'plan' ? !isDone({ id }, rest.at(-1)) : kind !== 'step' || !get(rest.join(':'))?.done; });
export function snooze({ tag, title, body, view }) {
  const at = new Date(Date.now() + 36e5), str = (v, n) => String(v || '').slice(0, n);
  set('snooze', { type: 'snooze', list: [...snoozed().filter(x => x.id !== tag), { id: str(tag, 290), at: at.toISOString(), title: str(title, 120), body: str(body, 240), view: str(view, 30) }].slice(-20) });
  toast(onHere() ? `I’ll knock again at ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Saved, but reminders are off on this device');
}
// ---------- the number on the app icon ----------
// The coming days' counts stay on this device, so a reminder can put the right one on the icon while the app is closed.
let shown = '';
async function number(left) {
  const n = left[today()] || 0;
  try { await (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.()); } catch { /* not installed, or not allowed here */ }
  try { const c = await caches.open('daybook-app'); if (Object.values(left).some(Boolean)) await c.put('left', new Response(JSON.stringify(left))); else await c.delete('left'); } catch { /* no storage here */ }
}
export function iconNumber() {
  if (!user()) return;
  const open = new Set(journeys().filter(g => !g.done).map(g => g.id)), left = settings().nonumber ? {} : leftOn(today(), { plans: d => (can('plans.add') ? plansOn(d).filter(canTick) : []), done: isDone, steps: (can('goals.steps') ? act('goals.steps') : []).filter(s => open.has(s.goal)) });
  const key = user().id + JSON.stringify(left); if (key === shown) return;
  shown = key; number(left);
}
let soon; watch(() => { clearTimeout(soon); soon = setTimeout(iconNumber, 300); });
// Nudges about shared things start with the other person's change, so the database only needs to know whether you want them.
let wanted = '';
async function wants() {
  const now = { shared: setup(settings().remind).shared.on && can('shared.things'), hide: !!settings().discreet }, key = user().id + JSON.stringify(now);
  if (key === wanted) return;
  try { await remind('wants', now); } catch (e) { if (e.code !== 'PGRST202') throw e; } // the database may not have this yet
  wanted = key;
}
let sent = '', busy = false;
export async function upload(force, extra = []) {
  if (!settings().remindOn || !user() || link.state !== 'online' || busy) return;
  await wants();
  const items = [...extra, ...coming()].slice(0, 200), key = user().id + JSON.stringify(items);
  if (!force && key === sent) return;
  busy = true;
  try { await remind('list', { items }); sent = key; } finally { busy = false; }
}
const quietly = () => upload().catch(() => {});
setInterval(() => { if (!document.hidden) { quietly(); iconNumber(); } }, 8000);
document.addEventListener('visibilitychange', () => { iconNumber(); if (document.hidden) quietly(); });
let joined = false; // once per visit, so the server knows this device is still in use
setInterval(() => { if (!joined && onHere() && link.state === 'online') { joined = true; join().catch(() => {}); } }, 5000);

// ---------- Settings ----------
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const AHEAD = [['0', 'On the day'], ['1', 'The day before'], ['3', '3 days before'], ['7', 'A week before'], ['14', '2 weeks before']];
// The rows for some kinds only, for a page that has its own (the cycle page, for one). Without a list, everything.
export function reminderSettings(only) {
  const k = setup(settings().remind), save = (id, patch) => set('settings', { type: 'settings', remind: { ...(settings().remind || {}), [id]: { ...(settings().remind?.[id] || {}), ...patch } } });
  const ios = /iPhone|iPad/.test(navigator.userAgent), row = (label, on, change, about, key) => { const b = h('input', { type: 'checkbox', k: 'rem' + key, onchange: e => change(e.target.checked) }); b.checked = on; return h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), b); };
  const pick = (id, name, options) => h('select', { k: `rem${id}${name}`, 'aria-label': `${k[id].name}: ${name}`, value: k[id][name], onchange: e => save(id, { [name]: e.target.value }) }, options.map(([v, l]) => h('option', { value: v }, l)));
  const extra = x => [x.at && h('input', { type: 'time', required: true, k: 'remat' + x.id, 'aria-label': `${x.name}: time`, value: x.at, onchange: e => e.target.value && save(x.id, { at: e.target.value }) }),
    x.before !== undefined && pick(x.id, 'before', [['0', 'When it starts'], ['10', '10 min before'], ['30', '30 min before'], ['60', '1 hour before'], ['120', '2 hours before']]), x.days !== undefined && pick(x.id, 'days', AHEAD), x.day !== undefined && pick(x.id, 'day', [['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday'], ['1', 'Monday']]),
    x.week && h('div', { class: 'chips days' }, [1, 2, 3, 4, 5, 6, 0].map(d => h('button', { k: `remday${x.id}${d}`, 'aria-pressed': String(x.week.includes(d)), onclick: () => save(x.id, { week: x.week.includes(d) ? x.week.filter(n => n !== d) : [...x.week, d] }) }, WEEK[d])))];
  const wander = settings().remind?.wander?.on || false, goals = journeys().filter(g => !g.done), next = coming().slice(0, 3);
  const kinds = list => list.map(x => h('div', { class: 'remind' }, row(x.name, x.on, v => save(x.id, { on: v }), x.about, x.id), x.on && h('div', { class: 'row' }, extra(x))));
  if (only) return [kinds(only.map(id => k[id])), !onHere() && h('p', { class: 'meta' }, 'Reminders are still off on this device. Switch them on in Settings, under Reminders.')];
  return [
    !able() ? h('p', {}, ios ? 'On iPhone, first add Little Dumpling to your home screen: Share, then Add to Home Screen. Open it from there and come back here.' : 'This browser can’t show notifications.')
      : onHere() ? h('div', { class: 'row' }, h('button', { onclick: async () => { try { await upload(true, [{ id: 'test', at: new Date(Date.now() + 3000).toISOString(), title: `${baoName()} says hello`, body: 'This is how I’ll look when I have news.', view: 'calendar' }]); toast('A test is on its way, within about a minute'); } catch (e) { toast(e.message); } } }, 'Send a test'), h('button', { onclick: turnOff }, 'Turn off on this device'))
        : h('div', { class: 'row' }, h('button', { class: 'primary', disabled: !!ui.reminding, onclick: turnOn }, ui.reminding ? 'Turning on…' : 'Turn on for this device'), h('span', { class: 'meta' }, 'Each phone or computer is switched on separately.')),
    ui.remindError && h('p', { class: 'error', role: 'alert' }, ui.remindError),
    row('Hide details', !!settings().discreet, v => set('settings', { type: 'settings', discreet: v }), 'Notifications don’t name your plans or goals, so a locked screen gives nothing away', 'discreet'),
    'setAppBadge' in navigator && row('Number on the app icon', !settings().nonumber, v => set('settings', { type: 'settings', nonumber: !v }), `How many things are left today. It shows once Little Dumpling is on your home screen or installed${ios ? ' and notifications are on' : ''}.`, 'number'),
    h('h4', {}, 'What to remind you about'),
    KINDS.map(({ id }) => k[id]).filter(x => ({ study: can('study.on'), training: can('training.days'), checkin: can('chat.view'), shared: can('shared.things'), meds: can('rating.on') && !settings().nocare, cycle: can('cycle.ahead'), cook: can('meals.on'), fertile: !!act('cycle.fertility') })[x.id] ?? true).map(x => kinds([x])),
    can('study.on') && row('When I wander off while studying', wander, v => save('wander', { on: v }), 'A nudge as soon as you leave the clock', 'wander'),
    goals.length > 0 && k.steps.on && [h('h4', {}, 'Goals that may remind you'), goals.map(g => row(g.title, !g.quiet, v => set(g.id, { quiet: !v }), '', g.id))],
    h('p', { class: 'meta' }, next.length ? `Coming next: ${next.map(n => `${n.title} (${new Date(n.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })})`).join(', ')}.` : 'Nothing is coming up with these choices.'),
    h('p', { class: 'meta' }, 'Any event can have its own reminders, or none: open it and look under “Remind me”. Goals, and notes you put on a day, can too. Open Little Dumpling at least once a month to keep reminders coming.'),
  ];
}
