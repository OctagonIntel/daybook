// One box that looks through notes, plans, meals, goals and the rest. It all happens on this device.
import { register, all, get, h, ui, settle, fmt, today, monthStart, enabled, can, act, requestRender } from '../core.js';
import { findAll, pieces } from '../find-all.js';
import { ratingOf, levelName } from './rating.js';
import { nameNote, plainNote } from '../note-doc.js';
import { readPlan } from '../plan-share.js';

const KIND = { note: 'Day note', pad: 'Note', plan: 'Plan', meal: 'Meal', recipe: 'Library', goal: 'Goal', step: 'Goal step', drawing: 'Drawing', buy: 'To buy', food: 'Kitchen', win: 'Check-in', train: 'Training', memory: 'Bao knows', shared: 'Shared' };
const has = id => enabled().some(m => m.id === id);
const day = date => () => { ui.view = 'calendar'; ui.mode = 'month'; ui.date = date; ui.month = monthStart(date); };
const page = (view, more) => () => { ui.view = view; more?.(); };
// Only what is switched on, so hidden parts stay hidden.
function docs() {
  const out = [], add = (kind, title, text, date, open) => title && out.push({ kind, title, text: text || '', date: date || '', open });
  if (has('rating')) for (const d of all('day')) if (d.note) add('note', d.note, '', d.date, day(d.date));
  if (has('notes')) for (const n of all('note')) add('pad', nameNote(n), plainNote(n.body).replaceAll('\n', ' · '), (n.at || '').slice(0, 10), () => act('notes.open', n.id));
  if (has('plans')) for (const p of all('plan')) add('plan', p.title, '', p.date, day(p.date));
  if (has('meals')) {
    const seen = new Map(); for (const m of all('meal')) if (m.title) { const k = m.title.toLowerCase().trim(), old = seen.get(k); seen.set(k, { m: !old || m.date > old.m.date ? m : old.m, n: (old?.n || 0) + 1 }); }
    for (const { m, n } of seen.values()) add('meal', m.title, `${(m.ingredients || '').replaceAll('\n', ', ')}${n > 1 ? ` · planned ${n} times` : ''}`, m.date, day(m.date));
    for (const r of all('recipe')) add('recipe', r.title, [(r.ingredients || '').replaceAll('\n', ', '), (r.steps || '').replaceAll('\n', ' ')].filter(Boolean).join(' · '), '', page('meals', () => { ui.mealtab = 'library'; ui.recipe = r.id; ui.edit = null; }));
  }
  if (has('goals')) { for (const g of all('journey')) add('goal', g.title, g.why, g.done || g.due, page('goals')); for (const g of all('goal')) add('goal', g.title, '', g.due, page('goals')); for (const s of all('step')) if (get(s.goal)) add('step', s.title, get(s.goal).title, s.done || s.date, page('goals')); }
  if (has('bao')) for (const d of all('drawing')) add('drawing', d.name, '', d.date, d.date ? day(d.date) : page('bao', () => { ui.baotab = 'wear'; }));
  if (has('shopping')) { for (const s of all('shop')) if (!s.cleared) add('buy', s.text, s.from, '', page('shopping', () => { ui.foodTab = 'buy'; })); for (const f of all('food')) add('food', f.name, '', '', page('shopping', () => { ui.foodTab = 'home'; })); }
  if (can('shared.things')) for (const t of act('shared.things').filter(t => t.kind !== 'plan' || has('plans'))) add('shared', t.title, t.kind === 'note' ? plainNote(t.body).replaceAll('\n', ' · ') : t.entries.map(e => e.text).join(', '), t.kind === 'plan' ? readPlan(t.body)?.date : '', t.kind === 'plan' ? day(readPlan(t.body)?.date || today()) : page('shared', () => { ui.sharedopen = t.id; }));
  if (has('chat')) for (const c of all('checkin')) for (const t of [c.win, c.block]) add('win', t, '', c.date, day(c.date));
  if (has('training')) for (const w of all('workout')) if (w.note) add('train', w.note, w.kind, w.date, day(w.date));
  if (can('memory.list')) for (const f of all('fact')) add('memory', f.said, '', '', page('bao', () => { ui.baotab = 'memory'; }));
  return out;
}
const marked = (text, q) => pieces(text, q).map(p => (p.hit ? h('mark', {}, p.text) : p.text));
function view() {
  const q = ui.find || '', hits = findAll(q, docs()), kinds = [...new Set(hits.map(x => x.kind))], only = kinds.includes(ui.findkind) ? ui.findkind : '', list = only ? hits.filter(x => x.kind === only) : hits, n = ui.findmore || 30;
  const box = h('input', { k: 'find', type: 'search', maxlength: 100, autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Search everything', placeholder: 'A note, a plan, a meal…', value: q, oninput: e => { ui.find = e.target.value; ui.findmore = 0; settle(e.target); requestRender(); } });
  if (!ui.findopen) { ui.findopen = true; setTimeout(() => document.querySelector('[data-k=find]')?.focus(), 30); }
  return h('div', { class: 'page searchpage' }, h('h2', {}, 'Search'), box,
    kinds.length > 1 && h('div', { class: 'chips' }, h('button', { 'aria-pressed': String(!only), onclick: () => { ui.findkind = ''; requestRender(); } }, `All ${hits.length}`), kinds.map(k => h('button', { 'aria-pressed': String(only === k), onclick: () => { ui.findkind = k; requestRender(); } }, `${KIND[k]} ${hits.filter(x => x.kind === k).length}`))),
    h('p', { class: 'meta', role: 'status' }, q.trim().length < 2 ? 'Searches everything you’ve written, on this device.' : hits.length ? '' : `Nothing with “${q.trim()}”. Try fewer letters.`),
    list.length > 0 && h('ul', { class: 'list results' }, list.slice(0, n).map((x, i) => h('li', {}, h('button', { class: 'itemtext', k: 'hit' + i, onclick: () => { x.open(); requestRender(); scrollTo(0, 0); } }, h('span', { class: 'title' }, marked(x.title, q)), x.text && h('span', { class: 'meta' }, marked(x.text, q)), h('span', { class: 'meta' }, [KIND[x.kind], x.date && fmt(x.date, { day: 'numeric', month: 'short', year: 'numeric' }), x.kind === 'note' && ratingOf(x.date) && levelName(ratingOf(x.date))].filter(Boolean).join(' · ')))))),
    list.length > n && h('button', { class: 'quiet', onclick: () => { ui.findmore = n + 30; requestRender(); } }, `${list.length - n} more`));
}
register({ id: 'search', name: 'Search', about: 'Find any note, plan, meal or goal, with the magnifying glass at the top.', corner: true, view });
