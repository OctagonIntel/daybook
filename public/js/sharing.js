// What you share with others, kept apart from your own records: its own copy on this device and its own calls to the server.
// Ticking and adding to lists works offline and is sent later. Notes are saved while online, so nobody's words get overwritten.
import * as cloud from './cloud.js';
import { requestRender, link, toast } from './core.js';
import { readPlan } from './plan-share.js';
import { sweepPictures } from './shared-pics.js';

const KEY = 'daybook-shared', blank = owner => ({ owner, tag: '', view: null, queue: [], drafts: {} });
const me = () => cloud.user()?.id || '';
let here;
try { here = JSON.parse(localStorage.getItem(KEY)); } catch { /* unreadable: start again */ }
function box() { if (!here || here.owner !== me()) here = blank(me()); return here; }
function keep() { try { if (me()) localStorage.setItem(KEY, JSON.stringify(box())); } catch { /* full or blocked: still works while open */ } requestRender(); }
document.addEventListener('signed-out', () => { here = null; try { localStorage.removeItem(KEY); } catch { /* blocked */ } });

export const state = { error: '', asked: 0, busy: false };
export const loaded = () => !!box().view;
export const mine = () => box().view?.me || null;
export const people = () => box().view?.people || [];
export const inviteUntil = () => box().view?.invite || '';
export const unsent = () => box().queue.length;
// The list as it will be once everything waiting here has been sent.
export function applied(things, queue) {
  return things.map(t => {
    let entries = t.entries;
    for (const o of queue) if (o.thing === t.id) entries = o.gone ? entries.filter(e => e.id !== o.id) : 'text' in o ? (entries.some(e => e.id === o.id) ? entries : [...entries, { id: o.id, text: o.text, got: false }]) : entries.map(e => (e.id === o.id ? { ...e, got: o.got } : e));
    return entries === t.entries ? t : { ...t, entries };
  });
}
export const things = () => applied(box().view?.things || [], box().queue);
// Plans on everyone's calendar. Worked out once per answer from the server, because the calendar asks for every day it draws.
let planned = { from: null, list: [] };
export function sharedPlans() {
  const from = box().view?.things || null;
  if (planned.from !== from) planned = { from, list: (from || []).filter(t => t.kind === 'plan').map(t => { const p = readPlan(t.body); return p && { ...p, id: 'sh:' + t.id, type: 'plan', title: t.title, goal: '', shared: t }; }).filter(Boolean) };
  return planned.list;
}
export const thing = id => things().find(t => t.id === id);

// What someone else changed since you last opened it. The first answer on a device counts as seen, so nothing old is called new.
export const isNew = t => !!t.edited && !!box().seen && box().seen[t.id] !== t.at;
export const changed = t => isNew(t) && t.id in box().seen; // rather than shared with you for the first time
export const news = () => (box().view ? box().view.things.filter(isNew).length + people().filter(p => p.state === 'asks').length : 0);
export function saw(t) { if (t && isNew(t)) { box().seen[t.id] = t.at; setTimeout(keep, 0); } }
// Opening the page also cancels notifications that are still waiting. Nothing depends on it, so it may fail quietly.
let looked = '';
export function looking() { if (loaded() && looked !== box().tag) { looked = box().tag; cloud.remind('seen', {}).catch(() => {}); } }

const WORDS = { PGRST202: 'Sharing isn’t set up in the database yet.' };
export const explain = e => (!e.status || e.status >= 500 ? 'That needs a connection. Try again when you’re online.' : WORDS[e.code] || e.message);
let again = false;
export async function refresh() {
  if (!me() || !cloud.configured) return;
  if (state.busy) { again = true; return; }
  state.busy = true; state.asked = Date.now();
  const owner = me();
  try {
    do {
      again = false;
      while (box().queue.length) {
        const ops = box().queue.slice(0, 200);
        try { await cloud.share('entries', { ops }); } catch (e) { if (!e.status || e.status >= 500 || e.status === 401 || e.status === 429) throw e; toast('A change to a shared list couldn’t be saved'); }
        if (me() !== owner) return;
        box().queue.splice(0, ops.length);
      }
      const v = await cloud.share('view', { seen: box().view ? box().tag : null });
      if (me() !== owner) return;
      if (v) { const { tag, ...view } = v, old = box().seen; Object.assign(box(), { tag, view, seen: Object.fromEntries(view.things.filter(t => !old || t.id in old).map(t => [t.id, old ? old[t.id] : t.at])) }); sweepPictures(view.things, box().drafts); }
      if (v || state.error) { state.error = ''; keep(); }
    } while (again);
  } catch (e) { const said = explain(e); if (!e.signedOut && state.error !== said) { state.error = said; requestRender(); } } finally { state.busy = false; }
}
// Something that has to reach the server now. Gives back its answer, or undefined after saying what went wrong.
export async function ask(name, body) {
  try { const answer = await cloud.share(name, body); await refresh(); return answer ?? null; } catch (e) { toast(explain(e)); return undefined; }
}
export function change(...ops) { box().queue.push(...ops); keep(); refresh(); }
export const draft = id => box().drafts[id];
export function setDraft(id, d) { if (d) box().drafts[id] = d; else delete box().drafts[id]; try { localStorage.setItem(KEY, JSON.stringify(box())); } catch { /* full or blocked */ } }

// Looks often while you're on the page, now and then otherwise, and never for people who don't share anything.
export function watchShared(looking) {
  setInterval(() => {
    if (document.hidden || ['setup', 'locked', 'connecting'].includes(link.state)) return;
    const gap = looking() ? 8000 : people().length || unsent() ? 60000 : Infinity;
    if (Date.now() - state.asked > gap) refresh();
  }, 4000);
  addEventListener('online', () => { if (loaded()) refresh(); });
}
