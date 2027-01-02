// The week, hour by hour: seven days side by side, or three on a phone. What lasts all day sits on top, everything with a time below.
// Tap an empty hour for a new event. Hold and drag an event to move it, or its lower edge to make it longer.
import { h, ui, today, addDays, daysBetween, range, fmt, weekStart, requestRender } from './core.js';
import { eventsOn, isDone, planBy, openPlan, reschedule, target } from './modules/plans.js';
import { long } from './plan-dates.js';
import { lift, dayAt } from './drag.js';

const HOUR = 46, narrow = matchMedia('(max-width: 700px)'); narrow.addEventListener('change', () => requestRender());
export const weekSize = () => (narrow.matches ? 3 : 7);
export function weekDays() {
  const n = weekSize(); if (n === 7) return range(weekStart(ui.date), addDays(weekStart(ui.date), 6));
  if (!ui.threefrom || ui.date < ui.threefrom || ui.date > addDays(ui.threefrom, 2)) ui.threefrom = ui.date;
  return range(ui.threefrom, addDays(ui.threefrom, 2));
}
export function weekTitle() { const d = weekDays(), a = d[0], b = d.at(-1), same = a.slice(0, 7) === b.slice(0, 7); return `${same ? Number(a.slice(8)) : fmt(a, { day: 'numeric', month: 'short' })} – ${fmt(b, { day: 'numeric', month: same ? 'long' : 'short' })}`; }
const mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), clock = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, near = m => Math.round(m / 15) * 15;
const topped = p => long(p) || !p.time;

// Things at the same time stand beside each other.
function lanes(list) {
  const out = []; let group = [], until = 0; const close = () => { const wide = Math.max(1, ...group.map(g => g.lane + 1)); for (const g of group) g.of = wide; out.push(...group); group = []; };
  for (const p of list) { const a = mins(p.time), b = Math.max(a + 30, p.end ? mins(p.end) : a + 60); if (group.length && a >= until) { close(); until = 0; } let lane = 0; while (group.some(g => g.lane === lane && g.b > a)) lane++; group.push({ p, a, b: Math.min(1440, b), lane }); until = Math.max(until, b); }
  close(); return out;
}
function bars(days) {
  const found = new Map(), taken = [];
  days.forEach((d, i) => { for (const p of eventsOn(d).filter(topped)) { const k = p.id + (p.from || d), r = found.get(k) || { p, at: p.from || d, from: i, to: i }; r.to = i; found.set(k, r); } });
  return [...found.values()].sort((a, b) => a.from - b.from || b.to - a.to).map(r => { let row = 0; while (taken[row] >= r.from) row++; taken[row] = r.to; return { ...r, row }; });
}
let top = null;
export function weekView(pick) {
  const days = weekDays(), all = bars(days), rows = Math.max(0, ...all.map(b => b.row + 1)), most = ui.open.weektop ? 99 : 3, d0 = new Date(), now = d0.getHours() * 60 + d0.getMinutes();
  const open = (p, at) => openPlan(p.outside ? p : planBy(p.id) || p, at), look = (p, at) => `tint-${p.tint || 'none'}${isDone(p, at) ? ' did' : ''}${p.outside ? ' outside' : ''}`;
  const grab = (p, at, day) => e => { if (p.outside) return; const grip = e.target.closest('.grip'), box = e.currentTarget, scroller = box.closest('.whours'), y0 = e.clientY, s0 = scroller?.scrollTop || 0, moved = y => ((y - y0 + (scroller?.scrollTop || 0) - s0) / HOUR) * 60;
    const a = p.time && mins(p.time), b = p.time && (p.end && !long(p) ? mins(p.end) : Math.min(1439, a + 60)), label = box.querySelector('.wtime'), was = label?.textContent;
    const plan = (x, y) => { if (grip) { const end = Math.min(1439, Math.max(a + 15, near(b + moved(y)))); return { end: clock(end) }; } const d = dayAt(x, y) || day, patch = { date: addDays(at, daysBetween(day, d)) }; if (scroller && !long(p)) { const start = Math.min(1425, Math.max(0, near(a + moved(y)))); patch.time = clock(start); if (p.end) patch.end = clock(Math.min(1439, start + b - a)); } return patch; };
    lift(e, { el: box, ghost: !grip, scroll: !scroller,
      move(x, y) { const q = plan(x, y); target(grip ? '' : q.date && addDays(q.date, daysBetween(at, day))); if (label) label.textContent = grip ? `${p.time}–${q.end}` : q.time || was; if (grip) box.style.height = `${((mins(q.end) - a) / 60) * HOUR - 2}px`; if (scroller) { const r = scroller.getBoundingClientRect(); if (y < r.top + 30) scroller.scrollTop -= 8; else if (y > r.bottom - 30) scroller.scrollTop += 8; } },
      drop(x, y) { target(''); if (label) label.textContent = was; const q = plan(x, y); box.style.height = ''; reschedule(p.id, at, q).finally(requestRender); }, cancel() { target(''); if (label) label.textContent = was; requestRender(); } }); };
  const scroller = h('div', { class: 'whours', role: 'group', 'aria-label': 'Hour by hour', tabindex: 0, onscroll: e => { top = e.currentTarget.scrollTop; } }, h('div', { class: 'wgrid', vars: { n: days.length, hour: `${HOUR}px` } },
    h('div', { class: 'wtimes', 'aria-hidden': 'true' }, Array.from({ length: 23 }, (_, i) => h('span', { vars: { at: i + 1 } }, `${i + 1}`))),
    days.map(d => h('div', { class: 'wcol' + (d === today() ? ' now' : ''), 'data-day': d, onclick: e => { if (e.target !== e.currentTarget) return; const r = e.currentTarget.getBoundingClientRect(), m = Math.min(1380, Math.floor((((e.clientY - r.top) / HOUR) * 60) / 30) * 30); pick(d); openPlan(null, d, { time: clock(m), end: clock(Math.min(1439, m + 60)) }); } },
      lanes(eventsOn(d).filter(p => !topped(p))).map(({ p, a, b, lane, of }) => h('button', { class: `wevent ${look(p, d)}${b - a < 45 ? ' slim' : ''}`, k: 'we' + p.id + d, vars: { a: a / 60, b: b / 60, lane, of }, 'aria-label': `${p.title}, ${fmt(d, { weekday: 'long' })} ${p.time}${p.end ? ` to ${p.end}` : ''}${isDone(p, d) ? ', done' : ''}`, onpointerdown: grab(p, d, d), onclick: () => open(p, d) }, h('b', {}, p.title), h('span', { class: 'wtime' }, p.end ? `${p.time}–${p.end}` : p.time), !p.outside && h('i', { class: 'grip', 'aria-hidden': 'true' }))),
      d === today() && h('i', { class: 'wnow', 'aria-hidden': 'true', vars: { at: now / 60 } })))));
  // Starts at the first thing of the week, or at seven. After that it stays where you left it.
  setTimeout(() => { if (!scroller.isConnected) return; if (top === null) { const first = Math.min(...days.flatMap(d => eventsOn(d).filter(p => !topped(p)).map(p => mins(p.time))), days.includes(today()) ? Math.max(0, now - 60) : 1440, 480); top = Math.max(0, (first / 60) * HOUR - 24); } scroller.scrollTop = top; }, 0);
  return h('div', { class: 'week' },
    h('div', { class: 'wtop', vars: { n: days.length } }, h('span'), days.map(d => h('button', { class: 'whead' + (d === today() ? ' now' : ''), k: 'wh' + d, 'data-day': d, 'aria-pressed': String(d === ui.date), 'aria-label': fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }), onclick: () => pick(d) }, h('span', {}, fmt(d, { weekday: 'short' })), h('strong', {}, String(Number(d.slice(8))))))),
    rows > 0 && h('div', { class: 'wall', vars: { n: days.length, rows: Math.min(rows, most) } }, h('span', { class: 'meta' }, 'All day'), days.map((d, i) => h('i', { class: 'wday', 'data-day': d, vars: { c: i + 2 } })), all.filter(b => b.row < most).map(b => h('button', { class: `wbar ${look(b.p, b.at)}`, k: 'wb' + b.p.id + b.at, vars: { c: b.from + 2, n: b.to - b.from + 1, r: b.row + 1 }, onpointerdown: e => { const over = dayAt(e.clientX, e.clientY); grab(b.p, b.at, over || days[b.from])(e); }, onclick: () => open(b.p, b.at) }, b.p.title))),
    rows > 3 && h('button', { class: 'quiet', onclick: () => { ui.open.weektop = !ui.open.weektop; requestRender(); } }, ui.open.weektop ? 'Show fewer' : 'Show all'), scroller);
}
