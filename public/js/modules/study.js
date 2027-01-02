// Study sessions: a clock that notices when you leave, Bao reading beside you, and a bun in the steamer for each session.
import { register, all, on, get, set, newId, remove, h, svg, ui, settings, today, addDays, range, weekStart, fmt, toast, act, can, requestRender } from '../core.js';
import { columns, tile } from './chart.js';
import { bao, baoName } from './bao.js';
import { GLASSES } from '../bao-art.js';
import { journeys, stepsOf } from './journeys.js';
import { lift } from '../drag.js';
import { fresh, counted, leave, back, decide, pause, resume, wake, bake, BUNS, length } from './study-clock.js';

// The running session stays on this device, so a closed app can pick it up again.
const KEY = 'daybook-study';
let now = null;
try { now = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked */ }
const keep = s => { now = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* blocked */ } };
const minutesOn = date => on('study', date).reduce((t, s) => t + s.minutes, 0);
const week = () => range(weekStart(today()), addDays(weekStart(today()), 6)).reduce((t, d) => t + minutesOn(d), 0);
export const aim = () => Number(settings().studyAim) || 0;
export const studiedFor = goal => all('study').filter(s => s.goal === goal).reduce((t, s) => t + s.minutes, 0);
export const running = () => !!now;

// ---------- noticing ----------
// "On paper" means this screen should stay put; "on this device" means you may read in another window beside it.
const here = () => !document.hidden && ui.view === 'study' && (now?.where === 'device' || document.hasFocus());
let lock = null;
async function awake() {
  const want = !!now && !now.paused && here();
  try { if (want && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } else if (!want && lock) { await lock.release(); lock = null; } } catch { lock = null; }
}
export function check() {
  if (!now || now.paused) return awake();
  const t = Date.now();
  if (!here() && now.since) { keep(leave(now, t)); if (document.hidden && settings().remind?.wander?.on) tell(); requestRender(); } else if (here() && now.left) { keep(back(now, t)); requestRender(); }
  awake();
}
// A local nudge, only if you asked for it in Settings and allowed notifications.
async function tell() {
  if (globalThis.Notification?.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.ready;
  reg?.showNotification(`${baoName()} stopped the clock`, { body: 'Come back when you’re ready. The steamer is still warm.', tag: 'wander', icon: 'notes/wander.png', badge: 'notes/badge.png', data: { view: 'study' } });
}
if (now) keep(wake(now));
for (const e of ['visibilitychange', 'blur', 'focus', 'pagehide']) (e === 'visibilitychange' ? document : window).addEventListener(e, () => setTimeout(check, e === 'blur' ? 150 : 0));
setInterval(() => {
  if (!now) return;
  if (!now.paused && here() !== !!now.since) check(); // also catches another page inside Little Dumpling
  if (now.since) keep({ ...now, beat: Date.now() });
  const c = document.querySelector('.clock'), t = counted(now, Date.now());
  if (c) { c.textContent = face(t); document.querySelector('.steamer')?.style.setProperty('--steam', String(Math.min(1, t / (now.minutes * 60000 || 25 * 60000)))); }
  if (now.minutes && !now.rang && t >= now.minutes * 60000) { keep({ ...now, rang: true }); navigator.vibrate?.([80, 60, 80]); toast('That’s your time. Stop here, or keep going.'); requestRender(); }
}, 1000);
const face = ms => { const s = Math.floor(ms / 1000), m = Math.floor(s / 60); return `${m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };

export function start({ goal = '', step = '', minutes = 25, where } = {}) {
  ui.view = 'study'; ui.started = true;
  if (now) return requestRender();
  ui.baked = null;
  keep(fresh(Date.now(), { goal, step, minutes, where: where || settings().studyWhere || 'paper', date: today(), hour: new Date().getHours() }));
  requestRender(); setTimeout(check, 50);
}
function finish() {
  const s = now.gap ? decide(now, false) : now, minutes = Math.round(counted(s, Date.now()) / 60000);
  keep(null); awake();
  if (minutes < 1) { toast('Under a minute, so nothing was saved'); return requestRender(); }
  const id = newId('study');
  set(id, { type: 'study', date: s.date, hour: s.hour, begun: s.begun, goal: s.goal, step: s.step, minutes, slips: s.slips });
  ui.baked = { id, minutes, step: s.step };
}

// ---------- pictures ----------
export const bun = (b, hidden) => svg('svg', { viewBox: '0 0 60 50', class: 'bun' + (hidden ? ' secret' : ''), 'aria-hidden': 'true' },
  svg('ellipse', { cx: 30, cy: 45, rx: 22, ry: 3, fill: '#000', opacity: 0.14 }),
  svg('path', { d: 'M30 8c13 2 24 13 24 24 0 9-10 12-24 12S6 41 6 32C6 21 17 10 30 8z', fill: hidden ? 'currentColor' : b.dough }),
  !hidden && svg('path', { d: 'M30 9c-2 5-6 8-11 10M30 9v11M30 9c2 5 6 8 11 10', fill: 'none', stroke: b.top, 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
  !hidden && svg('circle', { cx: 30, cy: 9, r: 3.2, fill: b.top }));
const steamer = (share, open) => svg('svg', { viewBox: '0 0 120 96', class: 'steamer' + (open ? ' on' : ''), 'aria-hidden': 'true' },
  ...[40, 60, 80].map(x => svg('path', { class: 'steam', d: `M${x} 30c-5-7 5-10 0-18`, fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round' })),
  svg('path', { d: 'M18 46c4-12 22-16 42-16s38 4 42 16z', fill: '#d9a55f' }), svg('path', { d: 'M55 30h10v-5H55z', fill: '#a9683b' }),
  svg('path', { d: 'M14 46h92v36a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z', fill: '#c98f4a' }), svg('path', { d: 'M14 46h92v7H14zM14 76h92v6H14z', fill: '#a9683b' }),
  ...[30, 45, 60, 75, 90].map(x => svg('path', { d: `M${x} 54v21`, stroke: '#b67c3c', 'stroke-width': 2 })));

// ---------- the page ----------
const goalName = s => get(s.step)?.title || get(s.goal)?.title || 'Studying';
function session() {
  const gone = Math.round(now.gap / 60000), name = baoName(), t = counted(now, Date.now());
  const pot = steamer(0, !!now.since); pot.style.setProperty('--steam', String(Math.min(1, t / (now.minutes * 60000 || 25 * 60000))));
  return h('section', { class: 'studying' },
    get(now.step) && h('p', { class: 'meta' }, get(now.goal)?.title || ''), h('h3', {}, goalName(now)),
    h('div', { class: 'desk' }, bao(now.paused ? 'nap' : 'happy', GLASSES, `${name}, reading beside you`, now.paused ? '' : 'study'), pot),
    h('p', { class: 'clock', role: 'timer' }, face(t)), h('p', { class: 'meta' }, now.paused ? 'Paused' : now.rang ? 'Time’s up. Anything more is extra.' : now.minutes ? `of ${now.minutes} minutes` : 'No limit'),
    now.gap > 0 ? h('div', { class: 'gap' }, h('p', { class: 'bubble' }, `You were away for ${gone < 1 ? 'less than a minute' : length(gone)}, so I held the clock. Were you still studying?`),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { keep(decide(now, true)); requestRender(); } }, 'Yes, count it'), h('button', { onclick: () => { keep(decide(now, false)); requestRender(); } }, 'No, leave it out')))
      : h('div', { class: 'row' }, h('button', { onclick: () => { keep(now.paused ? resume(now, Date.now()) : pause(now, Date.now())); requestRender(); setTimeout(check, 50); } }, now.paused ? 'Carry on' : 'Pause'), h('button', { class: 'primary', onclick: finish }, 'Finish')),
    h('p', { class: 'meta small' }, now.where === 'device' ? 'Reading beside this window is fine. If you hide this page, the clock waits.' : 'If you leave this page, the clock waits for you.'));
}
function setup() {
  const open = journeys().filter(g => !g.done), pick = ui.study ||= { goal: (open.find(g => g.area === 'education') || open[0])?.id || '', step: '', minutes: 25 }, where = settings().studyWhere || 'paper';
  const steps = pick.goal && get(pick.goal) ? stepsOf(get(pick.goal)).filter(s => !s.done) : [];
  const chips = (list, name) => h('div', { class: 'chips' }, list.map(([v, l]) => h('button', { 'aria-pressed': String(pick[name] === v), k: name + v, onclick: () => { pick[name] = v; if (name === 'goal') pick.step = ''; requestRender(); } }, l)));
  return h('section', { class: 'guide' },
    h('div', {}, h('h3', {}, 'What are you studying?'), chips([...open.map(g => [g.id, g.title]), ['', 'Something else']], 'goal')),
    steps.length > 0 && h('label', { class: 'stack' }, h('span', { class: 'label' }, 'Which part?'), h('select', { k: 'studystep' + pick.goal, value: pick.step, onchange: e => { pick.step = e.target.value; } }, h('option', { value: '' }, 'In general'), steps.map(s => h('option', { value: s.id }, s.title)))),
    h('div', {}, h('span', { class: 'label' }, 'How long?'), chips([[10, '10 min'], [25, '25 min'], [50, '50 min'], [0, 'No limit']], 'minutes')),
    h('div', {}, h('span', { class: 'label' }, 'Where’s the material?'), h('div', { class: 'switch', role: 'group', 'aria-label': 'Where’s the material?' }, [['paper', 'Paper or elsewhere'], ['device', 'On this screen']].map(([v, l]) => h('button', { 'aria-pressed': String(where === v), onclick: () => set('settings', { type: 'settings', studyWhere: v }) }, l)))),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => start(pick) }, 'Start')));
}
function baked() {
  const b = ui.baked, got = bake(all('study')).find(x => x.session === b.id), step = get(b.step);
  return h('section', { class: 'guide fresh' }, got ? [h('div', { class: 'newbun' }, bun(got.bun)), h('h3', {}, got.first ? `New: ${got.bun.name}!` : got.bun.name), h('p', {}, `${length(b.minutes)} of study, steamed. ${got.first ? `${baoName()} has put it on the shelf and is pretending not to stare.` : 'One more for the shelf.'}`)]
    : [h('h3', {}, `${length(b.minutes)} saved`), h('p', {}, 'Ten minutes or more makes a bun. This still counts toward your hours.')],
  h('div', { class: 'row' }, step && !step.done && can('goals.finish') && h('button', { class: 'primary', onclick: () => { ui.baked = null; act('goals.finish', step.id); } }, `I finished “${step.title}”`), h('button', { class: step ? '' : 'primary', onclick: () => { ui.baked = null; requestRender(); } }, 'Nice')));
}
// Every bun you steamed can be given to Bao once. The shelf keeps its count either way: it's a collection, not a cupboard.
const eaten = id => get('treats')?.[id] || 0;
function feed(b, from, x, y) { const pic = bun(b); set('treats', { type: 'treats', [b.id]: eaten(b.id) + 1 }); document.dispatchEvent(new CustomEvent('bao-eats', { detail: { el: pic, at: { x, y }, bun: b.id } })); }
function treat(b, n) {
  const left = n - eaten(b.id), pal = document.getElementById('pal'); if (left < 1 || !can('bao.on') || settings().pal === 'off') return bun(b);
  return h('button', { class: 'treat', k: 'treat' + b.id, 'aria-label': `Give ${baoName()} a ${b.name}, ${left} left`, onclick: e => { const r = e.currentTarget.getBoundingClientRect(); feed(b, e.currentTarget, r.left + r.width / 2, r.top + r.height / 2); },
    onpointerdown: e => { const el = e.currentTarget; lift(e, { el, drop: (x, y) => { const r = pal.querySelector('.palbody').getBoundingClientRect(); if (Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y) < 110) feed(b, el, x, y); } }); } }, bun(b));
}
function shelf() {
  const list = bake(all('study')), by = new Map();
  for (const x of list) by.set(x.bun.id, (by.get(x.bun.id) || 0) + 1);
  return h('section', { class: 'block' }, h('h3', {}, 'Bun shelf'), h('p', { class: 'meta' }, list.length ? `${list.length} steamed, ${by.size} of ${BUNS.length} kinds found.` : 'Every session of ten minutes or more steams a bun. How you study decides which.'),
    list.some(x => by.get(x.bun.id) > eaten(x.bun.id)) && can('bao.on') && settings().pal !== 'off' && h('p', { class: 'meta' }, `Tap a bun to give it to ${baoName()}, or carry it over. It stays in your collection.`),
    h('ul', { class: 'bunshelf' }, [...BUNS].reverse().map(b => h('li', { class: by.has(b.id) ? '' : 'unknown' }, by.has(b.id) ? treat(b, by.get(b.id)) : bun(b, true), h('strong', {}, by.has(b.id) ? b.name : '?'), h('span', { class: 'meta' }, by.has(b.id) ? `×${by.get(b.id)}` : b.hint)))));
}
const chart = days => columns({ id: 'study', items: days.map(d => ({ key: d, tick: d === today() ? 'Today' : fmt(d, { day: 'numeric', month: 'short' }), n: minutesOn(d) || null, kind: d === today() ? 'current' : '', say: `${d === today() ? 'Today' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${minutesOn(d) ? length(minutesOn(d)) : 'no study'}` })), summary: `${length(days.reduce((t, d) => t + minutesOn(d), 0))} over ${days.length} days` });
const rows = list => h('ul', { class: 'list' }, list.map(s => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, goalName(s)), h('span', { class: 'meta' }, `${fmt(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${length(s.minutes)}`))), h('button', { class: 'quiet', 'aria-label': `Remove ${length(s.minutes)} of study`, onclick: () => remove([s.id], 'Session removed') }, '×'))));

register({
  id: 'study', name: 'Study', about: 'A corner table and a clock with company. Each session steams a bun.',
  signals: [{ id: 'study.minutes', label: 'Minutes studied', insight: 'Studied', count: d => minutesOn(d) }, { id: 'study.sessions', label: 'Study sessions', goalOnly: true, count: d => on('study', d).length }],
  measures: [{ id: 'study.time', label: 'Minutes of study a day', value: d => minutesOn(d), show: n => n.toFixed(0) }],
  actions: { 'study.start': o => { start(o); return true; }, 'study.for': studiedFor, 'study.on': minutesOn },
  marks: date => on('study', date).map(s => ({ kind: 'study', text: goalName(s), done: true })),
  brief: date => (minutesOn(date) ? length(minutesOn(date)) : date === today() ? 'Start a session' : ''),
  day: date => [on('study', date).length > 0 && rows(on('study', date)), date === today() && h('div', { class: 'row' }, h('button', { onclick: () => { ui.view = 'study'; requestRender(); scrollTo(0, 0); } }, now ? 'Back to your session' : 'Start a session'))],
  report(days) {
    const list = days.flatMap(d => on('study', d)), total = list.reduce((t, s) => t + s.minutes, 0);
    if (!total) return null;
    const by = new Map(), part = s => (s.hour < 12 ? 'morning' : s.hour < 17 ? 'afternoon' : 'evening'), parts = new Map();
    for (const s of list) { by.set(s.goal, (by.get(s.goal) || 0) + s.minutes); parts.set(part(s), [...(parts.get(part(s)) || []), s.minutes]); }
    const best = [...parts].filter(([, l]) => l.length >= 3).map(([p, l]) => [p, l.reduce((a, b) => a + b, 0) / l.length]).sort((a, b) => b[1] - a[1]);
    return { line: `You studied for ${length(total)} over ${new Set(list.map(s => s.date)).size} ${new Set(list.map(s => s.date)).size === 1 ? 'day' : 'days'}.`, facts: [...[...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, m]) => get(g) && `${get(g).title}: ${length(m)}.`), best.length > 1 && `Your ${best[0][0]} sessions run longest, about ${length(Math.round(best[0][1]))} each.`, aim() > 0 && `This week: ${length(week())} of the ${length(aim())} you’re aiming for.`], chart: () => chart(days.slice(-14)) };
  },
  view() {
    const total = week();
    return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Study')),
      now ? session() : ui.baked && get(ui.baked.id) ? baked() : setup(),
      h('div', { class: 'tiles' }, tile(length(minutesOn(today())), 'today'), tile(aim() ? `${length(total)} of ${length(aim())}` : length(total), 'this week'), tile(length(all('study').reduce((t, s) => t + s.minutes, 0)), 'in all')),
      shelf(), all('study').length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Last two weeks'), chart(range(addDays(today(), -13), today())), rows(all('study').sort((a, b) => (b.begun || 0) - (a.begun || 0)).slice(0, 5))));
  },
});
