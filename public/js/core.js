// Shared services every module uses: dates, storage + sync, DOM helper, module registry.

import * as cloud from './cloud.js';
import { shelf } from './shelf.js';
import { dress, setUp } from './pickers.js';

// ---------- dates ('YYYY-MM-DD' strings throughout) ----------
import { today, addDays, weekday, fmt, daysBetween, range, monthStart, addMonths, monthEnd } from './dates.js';
export { today, addDays, weekday, fmt, daysBetween, range, monthStart, addMonths, monthEnd };
export const weekStart = s => addDays(s, -((weekday(s) - (settings().sunday ? 0 : 1) + 7) % 7));

// ---------- store ----------
const KEY = 'daybook';
const blank = () => ({ owner: '', rev: 0, records: {}, outbox: [] });
let local;
try { local = { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { local = blank(); }
let version = 0;
let index = null;

// Pictures are too big for the small storage everything else is in, so what's in them goes on a bigger shelf (shelf.js) and only a
// marker stays behind. Until the shelf says it has one, it is kept here as well, so a change can't get lost in between.
const heavy = id => id.startsWith('pic:');
const light = (o, id, data) => (heavy(id) && data && shelf.has(id, data) ? { ...o, data: undefined } : o);
function persist() {
  const records = { ...local.records };
  for (const id in records) if (heavy(id)) { const r = records[id]; if (!r.type) shelf.put(id, '', persist); else if ('data' in r) { shelf.put(id, r.data, persist); records[id] = light(r, id, r.data); } }
  const outbox = local.outbox.map(op => (op.patch.data && op.patch.data === local.records[op.id]?.data ? { ...op, patch: light(op.patch, op.id, op.patch.data) } : op));
  try { localStorage.setItem(KEY, JSON.stringify({ ...local, records, outbox })); } catch { /* storage full or blocked: still syncs while open */ }
}
// Puts the pictures back where they belong when the app opens. If some are gone, everything is fetched again.
const filled = shelf.all().then(kept => {
  let gone = false;
  for (const [id, r] of Object.entries(local.records)) if (heavy(id) && r.type && !('data' in r)) { if (kept.has(id)) r.data = kept.get(id); else gone = true; }
  for (const op of local.outbox) if (heavy(op.id) && op.patch.type && !('data' in op.patch) && kept.has(op.id)) op.patch.data = kept.get(op.id);
  if (gone) local.rev = 0;
  if (kept.size) { version++; index = null; requestRender(); }
});
function patchLocal({ id, patch }) { local.records[id] = { ...(local.records[id] || { id }), ...patch }; }
function changed() { version++; index = null; persist(); requestRender(); }

function build() {
  index = { type: {}, date: {} };
  for (const r of Object.values(local.records)) {
    if (r.deleted) continue;
    (index.type[r.type] ||= []).push(r);
    if (r.date) (index.date[r.type + r.date] ||= []).push(r);
  }
  return index;
}
export const all = type => (index || build()).type[type] || [];
export const on = (type, date) => (index || build()).date[type + date] || [];
export const get = id => { const r = local.records[id]; return r && !r.deleted ? r : undefined; };
export const getAny = id => local.records[id];
export const settings = () => get('settings') || {};
// Counting kcal is optional: without it Food is just the kitchen and the shopping list, and meals carry no numbers.
export const counting = () => !settings().nokcal;

const watchers = [];
export const watch = fn => watchers.push(fn); // told about changes made here, not ones synced from elsewhere
export function put(...ops) {
  const before = new Map(ops.map(o => [o.id, local.records[o.id]]));
  for (const op of ops) { patchLocal(op); local.outbox.push(op); }
  changed();
  watchers.forEach(f => f(ops, before));
  sync();
}
export const set = (id, patch) => put({ id, patch });
export const newId = type => type + ':' + [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, '0')).join('');

export function remove(ids, message) {
  const binned = new Date().toISOString();
  put(...ids.map(id => ({ id, patch: { deleted: true, binned } })));
  toast(message, () => put(...ids.map(id => ({ id, patch: { deleted: false } }))));
}

// ---------- sync ----------
export const link = { state: 'connecting', error: '' }; // setup | locked | connecting | online | offline | error
let busy = false, again = false;
function setLink(state, error = '') {
  if (link.state === state && link.error === error) return;
  Object.assign(link, { state, error });
  requestRender();
}
export async function sync() {
  if (!cloud.configured) return setLink('setup');
  if (!cloud.user()) return setLink('locked');
  if (busy) { again = true; return; }
  busy = true;
  await filled;
  if (!cloud.user()) { busy = false; return setLink('locked'); }
  const owner = cloud.user().id;
  // A different person signed in on this device: never mix their data.
  if (local.owner !== owner) { if (local.owner) { local = blank(); shelf.clear(); } local.owner = owner; changed(); }
  try {
    do {
      again = false;
      while (local.outbox.length) {
        // A few pictures at a time, so one request never gets too big.
        let size = 0, n = 0; while (n < local.outbox.length && n < 500 && (!n || size < 1e6)) size += (local.outbox[n++].patch.data?.length || 0) + 200;
        const ops = local.outbox.slice(0, n);
        await cloud.push(ops);
        if (local.owner !== owner) return;
        local.outbox.splice(0, ops.length);
        persist();
        if (!local.outbox.length) requestRender(); // the header stops saying it's saving
      }
      const rows = await cloud.pull(local.rev);
      if (local.owner !== owner) return;
      if (rows.length) {
        for (const r of rows) local.records[r.id] = { ...r.data, id: r.id };
        local.outbox.forEach(patchLocal); // changes made while we were waiting still win on this screen
        local.rev = rows.at(-1).rev;
        changed();
      }
    } while (again);
    setLink('online');
  } catch (e) {
    if (e.signedOut) { forgetHere(); setLink('locked'); }
    else if (!e.status || e.status >= 500) setLink('offline');
    else setLink('error', e.code === 'PGRST202' || e.code === 'PGRST205' ? 'The database isn’t set up yet. Run supabase/setup.sql in Supabase.' : e.message);
  } finally { busy = false; }
}
// For pulling down to refresh: waits until a round that was already running is finished too.
export async function refresh() { await sync(); while (busy) await new Promise(r => setTimeout(r, 100)); }
// The server ended this sign-in, perhaps because the device was lost: keep nothing readable here except changes that were
// never sent. Signing in again brings everything back.
function forgetHere() { shelf.clear(); local = { ...blank(), owner: local.owner, outbox: local.outbox }; changed(); document.dispatchEvent(new CustomEvent('signed-out')); }
export async function signOut() {
  await cloud.signOut();
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('daybook')) localStorage.removeItem(k); } catch { /* blocked */ }
  shelf.clear();
  local = blank();
  changed();
  document.dispatchEvent(new CustomEvent('signed-out'));
  setLink('locked');
}
// The server has just erased everything but the login, so this device starts again from what is left there. Still signed in.
export async function startOver() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('daybook') && k !== 'daybook-auth') localStorage.removeItem(k); } catch { /* blocked */ }
  shelf.clear();
  local = { ...blank(), owner: local.owner };
  changed();
  document.dispatchEvent(new CustomEvent('signed-out'));
  await refresh();
}
setInterval(() => { if (!document.hidden && ['online', 'offline', 'error'].includes(link.state)) sync(); }, 10000);
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
export const waiting = () => local.outbox.length;
export const everything = () => Object.values(local.records); // deleted ones too
export const exportData = more => JSON.stringify({ exported: new Date().toISOString(), records: Object.values(local.records).filter(r => r.type && r.type !== 'google'), ...more }, null, 1);

// ---------- DOM ----------
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'k') el.dataset.k = v;
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty('--' + n, x);
    else if (k === 'value' && tag !== 'option') el._value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
  if (tag === 'input' && (props?.type === 'date' || props?.type === 'time')) dress(el, props.type);
  if ('_value' in el) { el.value = el._value; }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el._initial = el.value;
  return el;
}
setUp(h, () => (settings().sunday ? 0 : 1));
export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids.filter(Boolean));
  return el;
}
export const ui = { view: 'calendar', mode: 'month', date: today(), month: monthStart(today()), edit: null, open: {} };

let root, renderApp, queued = false, pressing = false;
// A redraw between pointer-down and click would swallow the click, so wait it out.
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { pressing = false; if (queued) { queued = false; requestRender(); } }, 30), true);

export function mount(el, fn) { root = el; renderApp = fn; render(); }
export function requestRender() {
  if (queued || !root) return;
  queued = true;
  // Someone writing in a note isn't interrupted: the redraw happens when they stop (see note-pad.js).
  setTimeout(() => { if (pressing) return; queued = false; let at = document.activeElement; while (at && !at._hold) at = at.parentElement; if (!at?._hold()) render(); }, 0);
}
const keyOf = el => el.dataset.k || el.tagName + (el.getAttribute('aria-label') || el.textContent);
// Screens are rebuilt on every change, so movement is added afterwards: whatever changed slides or pops from how it was.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const MOVES = '.meter,.walker,.walked,.racebar i';
let just = null, lastView, lastPlace;
addEventListener('change', e => { if (e.target.type === 'checkbox') { just = e.target.dataset.k; navigator.vibrate?.(10); } }, true);
const snap = () => ({ moves: [...root.querySelectorAll(MOVES)].map(el => el.getAttribute('style')), on: new Set([...root.querySelectorAll('[aria-pressed=true]')].map(keyOf)) });
function animate(was) {
  const same = lastView === ui.view, pop = el => el.animate([{ scale: 0.9 }, { scale: 1.06 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
  lastView = ui.view;
  if (calm.matches) return;
  if (!same) return void root.querySelector('main')?.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], { duration: 200, easing: 'ease-out' });
  const now = [...root.querySelectorAll(MOVES)];
  if (now.length === was.moves.length) now.forEach((el, i) => { const to = el.getAttribute('style'); if (to === was.moves[i] || !was.moves[i]) return; el.style.cssText = was.moves[i]; void el.offsetWidth; el.style.cssText = to; });
  for (const el of root.querySelectorAll('[aria-pressed=true]:not(.cell)')) if (!was.on.has(keyOf(el))) pop(el);
  if (just) { const el = [...root.querySelectorAll('input[type=checkbox]')].find(x => x.dataset.k === just); if (el) pop(el); just = null; }
}
function render() {
  const was = snap();
  // Keep half-typed text, focus and cursor when data arrives from another device.
  const drafts = new Map();
  for (const el of root.querySelectorAll('input[data-k],textarea[data-k],select[data-k]')) if (el.type !== 'checkbox' && el.value !== el._initial) drafts.set(el.dataset.k, el.value);
  const a = document.activeElement;
  const focus = a && root.contains(a) ? { key: keyOf(a), s: a.selectionStart, e: a.selectionEnd } : null;
  const place = [ui.view, ui.noteopen, ui.sharedopen, ui.setpage].join('|');
  let screen;
  order = null; drawing = true;
  try { screen = renderApp(); } finally { drawing = false; }
  root.replaceChildren(screen);
  for (const el of root.querySelectorAll('[data-k]')) if (drafts.has(el.dataset.k)) el.value = drafts.get(el.dataset.k);
  if (focus) {
    const el = [...root.querySelectorAll('button,input,textarea,select,a')].find(x => keyOf(x) === focus.key);
    // On a new page, whoever uses the keyboard or a screen reader starts at its title rather than at the very top again.
    if (!el && place !== lastPlace) { const t = (root.querySelector('main h2, main h1') || root.querySelector('main')); t?.setAttribute('tabindex', '-1'); t?.focus({ preventScroll: true }); }
    if (el) {
      el.focus({ preventScroll: true });
      if (typeof focus.s === 'number') try { el.setSelectionRange(focus.s, focus.e); } catch { /* not a text field */ }
    }
  }
  lastPlace = place;
  animate(was);
}
// Mark a field as committed so its text isn't carried over as a draft.
export const settle = (...els) => els.forEach(el => { el._initial = el.value; });

let toastTimer;
export function toast(message, undo) {
  const box = document.getElementById('toast');
  const hide = () => { box.replaceChildren(); box.hidden = true; };
  clearTimeout(toastTimer);
  box.replaceChildren(h('span', {}, message));
  if (undo) box.append(h('button', { onclick: () => { undo(); hide(); } }, 'Undo'));
  box.hidden = false;
  toastTimer = setTimeout(hide, 6000);
}

// ---------- modules ----------
// A module may offer:
//   signals  things it can count per day. Goals and Insights can use any of them.
//   measures amounts per day (or null when unknown), for Insights to compare.
//   insights things worth telling you: { text, weight } or { text, next: true, label, go | run }.
//   actions  things other modules may ask it to do, through act('name', data).
//   strip    a line along the bottom of a calendar day: { kind, say }. optional: true keeps the module off until asked for.
//   marks    what to show on a calendar day;  view: its own page.
//   day      a section in the day panel; brief: its one-line summary while folded; urgent: true to unfold it.
//   report   (days) => { line, facts, chart, watch }, its chapter in Insights, or null when there is nothing to say.
const modules = [];
export const register = m => modules.push(m);
export const allModules = () => modules;
const place = m => { const i = (settings().order || ['goals', 'shopping', 'insights', 'notes', 'meals', 'study', 'training', 'bao']).indexOf(m.id); return i < 0 ? 99 : i; };
// Asked for many times while drawing a screen, and it can't change halfway, so it is worked out once per screen.
let drawing = false, order = null;
export const enabled = () => (drawing ? (order ||= sorted()) : sorted());
// Most parts start switched on. An optional one stays off until someone asks for it.
export const isOn = m => { const off = (settings().off || {})[m.id]; return m.optional ? off === false : !off; };
const sorted = () => modules.filter(isOn).sort((a, b) => place(a) - place(b));
export const moduleName = m => (m.label ? m.label() : m.name);
export const signals = () => enabled().flatMap(m => m.signals || []);
export const measures = () => enabled().flatMap(m => m.measures || []);
export const can = name => enabled().some(m => m.actions?.[name]);
export function act(name, data) {
  const m = enabled().find(x => x.actions?.[name]);
  return m ? m.actions[name](data) : undefined;
}
