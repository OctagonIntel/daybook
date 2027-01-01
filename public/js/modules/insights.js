// Insights: what to do next, what stands out, and how the weeks compare.
// Every module can add its own lines through insights(); the comparisons use any signal or measure.
import { register, h, ui, today, addDays, range, fmt, weekday, weekStart, signals, measures, enabled, requestRender } from '../core.js';
import { ratingOf, LEVELS } from './rating.js';
import { columns, tile } from './chart.js';

const mean = a => a.reduce((t, x) => t + x, 0) / a.length;
const avg = days => mean(days.map(ratingOf));
const MIN = 4; // fewer days than this on either side is mostly chance
const SPANS = { 30: '30 days', 90: '90 days', 365: 'Year' };
const one = n => n.toFixed(1);
const nameOf = s => s.insight || s.label;
const plain = () => signals().filter(s => !s.goalOnly && !s.id.startsWith('rating.'));

// Rated days split in two by something another module knows.
function pairs(days) {
  const out = [];
  const add = (label, aName, bName, a, b, next) => { if (a.length >= MIN && b.length >= MIN) out.push({ label, aName, bName, a, b, next, gap: avg(a) - avg(b) }); };
  for (const s of plain()) {
    const used = days.filter(d => s.count(d) > 0), first = days.find(d => s.count(d) > 0);
    const since = first ? days.filter(d => d >= first) : []; // days before you started using it say nothing
    add(nameOf(s), 'With', 'Without', used, since.filter(d => !s.count(d)));
    const after = since.filter(d => d > first);
    add(`The day after: ${nameOf(s).toLowerCase()}`, 'With', 'Without', after.filter(d => s.count(addDays(d, -1)) > 0), after.filter(d => !s.count(addDays(d, -1))), true);
  }
  for (const m of measures()) {
    const known = days.filter(d => d !== today() && m.value(d) !== null).sort((a, b) => m.value(a) - m.value(b)), half = Math.floor(known.length / 2);
    if (half >= MIN) add(`${m.label}: higher and lower half (split near ${m.show(m.value(known[half]))})`, 'Higher', 'Lower', known.slice(-half), known.slice(0, half));
  }
  return out.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
}
function standsOut(days, length, split) {
  const out = [], before = range(addDays(today(), -2 * length + 1), addDays(today(), -length)).filter(ratingOf);
  if (days.length >= 5 && before.length >= 5) {
    const gap = avg(days) - avg(before);
    out.push({ weight: 4, text: Math.abs(gap) < 0.2 ? `Your ratings are steady: ${one(avg(days))} now, ${one(avg(before))} in the ${length} days before.` : `Your days are rating ${gap > 0 ? 'higher' : 'lower'}: ${one(avg(days))} on average, ${gap > 0 ? 'up' : 'down'} from ${one(avg(before))} in the ${length} days before.` });
  }
  for (const p of split.filter(p => Math.abs(p.gap) >= 0.4).slice(0, 3)) out.push({ weight: 3 + Math.abs(p.gap), text: `${p.label}: days average ${one(avg(p.a))} ${p.aName.toLowerCase()} and ${one(avg(p.b))} ${p.bName.toLowerCase()}.` });
  const by = [0, 1, 2, 3, 4, 5, 6].map(w => days.filter(d => weekday(d) === w)).filter(l => l.length >= 3).sort((a, b) => avg(b) - avg(a));
  if (by.length > 2 && avg(by[0]) - avg(by.at(-1)) >= 0.5) out.push({ weight: 2.5, text: `${fmt(by[0][0], { weekday: 'long' })} is your best day (${one(avg(by[0]))}) and ${fmt(by.at(-1)[0], { weekday: 'long' })} your lowest (${one(avg(by.at(-1)))}).` });
  return out;
}
function weekTable() {
  const start = weekStart(today()), now = range(start, today()), last = now.map(d => addDays(d, -7));
  const rate = days => { const r = days.filter(ratingOf); return r.length ? one(avg(r)) : '–'; };
  const rows = [['Average rating', rate(now), rate(last)]];
  const sum = (s, days) => days.reduce((t, d) => t + s.count(d), 0);
  for (const s of signals().filter(s => !s.goalOnly && s.id !== 'rating.rated')) { const a = sum(s, now), b = sum(s, last); if (a || b) rows.push([nameOf(s), a, b]); }
  for (const m of measures()) {
    const of = days => { const v = days.slice(0, -1).map(m.value).filter(x => x !== null); return v.length ? m.show(mean(v)) : '–'; };
    if (of(now) !== '–' || of(last) !== '–') rows.push([`${m.label}, before today`, of(now), of(last)]);
  }
  return h('section', { class: 'block' }, h('h3', {}, 'This week and last week'),
    h('p', { class: 'meta' }, now.length === 7 ? 'Both full weeks' : `Both up to ${fmt(today(), { weekday: 'long' })}, so they compare fairly`),
    h('table', { class: 'full' }, h('thead', {}, h('tr', {}, ['', 'This week', 'Last week'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, String(c))))))));
}
function trend(length) {
  const weekly = length > 30, n = weekly ? Math.min(26, Math.ceil(length / 7)) : 30, end = weekly ? weekStart(today()) : today(), step = weekly ? 7 : 1;
  const items = Array.from({ length: n }, (_, i) => {
    const d = addDays(end, (i - n + 1) * step), days = range(d, addDays(d, step - 1)).filter(ratingOf), v = days.length ? avg(days) : null;
    const name = weekly ? `Week of ${fmt(d, { day: 'numeric', month: 'short' })}` : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
    return { key: d, tick: i === n - 1 ? (weekly ? 'This week' : 'Today') : fmt(d, { day: 'numeric', month: 'short' }), n: v, kind: v ? `heat${Math.round(v)}` : '', say: v ? `${name}: ${weekly ? `${one(v)} over ${days.length} rated ${days.length === 1 ? 'day' : 'days'}` : LEVELS[v - 1]}` : `${name}: not rated` };
  });
  return h('section', { class: 'block' }, h('h3', {}, weekly ? 'Average rating by week' : 'Rating by day'), columns({ id: 'trend', items, top: 5, summary: weekly ? `Last ${n} weeks. Full height is 5 out of 5.` : 'Full height is 5 out of 5.' }));
}
const bar = (label, value, n) => h('div', { class: 'barrow' }, h('span', {}, label),
  h('div', { class: 'track' }, value > 0 && h('div', { class: `fill heat${Math.round(value)}`, vars: { pct: (value / 5) * 100 + '%' } })),
  h('span', { class: 'count' }, value ? one(value) : '–', h('span', { class: 'meta' }, ` ${n} ${n === 1 ? 'day' : 'days'}`)));

register({
  id: 'insights', name: 'Insights', about: 'What to do next, and what your better days have in common.', needs: 'rating',
  view() {
    const length = ui.span || 90, days = range(addDays(today(), -length + 1), today()).filter(ratingOf), split = pairs(days);
    const told = enabled().flatMap(m => (m.insights ? m.insights() : [])), next = told.filter(t => t.next);
    const notes = [...told.filter(t => !t.next), ...standsOut(days, length, split)].sort((a, b) => b.weight - a.weight).slice(0, 7);
    let streak = 0;
    for (let d = ratingOf(today()) ? today() : addDays(today(), -1); ratingOf(d); d = addDays(d, -1)) streak++;
    const first = weekStart(today()), shown = split.filter(p => !p.next || Math.abs(p.gap) >= 0.4);
    return h('div', { class: 'page' },
      h('div', { class: 'bar' }, h('h2', {}, 'Insights'), h('div', { class: 'switch', role: 'group', 'aria-label': 'Time span' }, Object.entries(SPANS).map(([n, l]) => h('button', { 'aria-pressed': String(Number(n) === length), onclick: () => { ui.span = Number(n); requestRender(); } }, l)))),
      h('div', { class: 'tiles' },
        tile(days.length ? one(avg(days)) : '–', 'average rating', days.length > 0 && LEVELS[Math.round(avg(days)) - 1]),
        tile(String(days.filter(d => ratingOf(d) >= 4).length), 'good or great days', `of ${days.length} rated`),
        tile(String(streak), streak === 1 ? 'day rated in a row' : 'days rated in a row')),
      next.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Worth doing next'), h('ul', { class: 'says' }, next.slice(0, 6).map(t => h('li', {}, h('span', {}, t.text), h('button', { k: 'next' + t.text, onclick: () => { if (t.run) return t.run(); ui.view = t.go; requestRender(); scrollTo(0, 0); } }, t.label))))),
      h('section', { class: 'block' }, h('h3', {}, 'What stands out'),
        notes.length ? h('ul', { class: 'says' }, notes.map(t => h('li', {}, h('span', {}, t.text)))) : h('p', { class: 'empty' }, 'Keep rating days, ticking plans and logging food. Patterns show here once there are a couple of weeks to compare.')),
      weekTable(),
      days.length > 0 && trend(length),
      shown.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'What goes with better days'), h('p', { class: 'meta' }, 'Biggest differences first. These things happen together; one may not cause the other.'),
        shown.slice(0, ui.open.pairs ? 50 : 4).map(p => h('div', { class: 'pair' }, h('h4', {}, p.label), bar(p.aName, avg(p.a), p.a.length), bar(p.bName, avg(p.b), p.b.length))),
        shown.length > 4 && !ui.open.pairs && h('button', { onclick: () => { ui.open.pairs = true; requestRender(); } }, `Show all ${shown.length}`)),
      days.length >= 5 && h('section', { class: 'block' }, h('h3', {}, 'By weekday'), range(first, addDays(first, 6)).map(d => {
        const same = days.filter(x => weekday(x) === weekday(d));
        return bar(fmt(d, { weekday: 'short' }), same.length ? avg(same) : 0, same.length);
      })));
  },
});
