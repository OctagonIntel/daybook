// Insights: how things are going, one chapter at a time. What it says depends on how long you've used the app,
// which parts you use, and which goals you've set. Each module writes its own chapter through report().
import { register, h, ui, all, today, addDays, range, fmt, weekday, daysBetween, signals, measures, enabled, moduleName, can, act, counting, requestRender } from '../core.js';
import { ratingOf, levelName } from './rating.js';
import { columns } from './chart.js';

const mean = a => a.reduce((t, x) => t + x, 0) / a.length, avg = days => mean(days.map(ratingOf)), one = n => n.toFixed(1);
const MIN = 4; // fewer days than this on either side is mostly chance
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const SPANS = [[7, 'Week', 0], [30, 'Month', 8], [90, '3 months', 31], [365, 'Year', 91]];
const dated = ['day', 'eat', 'workout', 'check', 'saved', 'meal', 'drawing'];
const firstDay = () => [...dated.flatMap(t => all(t)).map(r => r.date), ...all('journey').map(g => g.start)].filter(d => d && d <= today()).sort()[0] || today();

// Rated days split in two by something another module knows.
function pairs(days) {
  const out = [], add = (say, a, b) => { if (a.length >= MIN && b.length >= MIN) out.push({ say, a: avg(a), b: avg(b), na: a.length, nb: b.length, gap: avg(a) - avg(b) }); };
  for (const s of signals().filter(s => !s.goalOnly && !s.id.startsWith('rating.'))) {
    const name = (s.insight || s.label).toLowerCase(), first = days.find(d => s.count(d) > 0), since = first ? days.filter(d => d >= first) : []; // days before you started using it say nothing
    add([name, 'With', 'Without'], since.filter(d => s.count(d) > 0), since.filter(d => !s.count(d)));
    const after = since.filter(d => d > first);
    add([`the day after: ${name}`, 'With', 'Without'], after.filter(d => s.count(addDays(d, -1)) > 0), after.filter(d => !s.count(addDays(d, -1))));
  }
  for (const m of measures()) {
    const known = days.filter(d => d !== today() && m.value(d)).sort((a, b) => m.value(a) - m.value(b)), half = Math.floor(known.length / 2);
    if (half >= MIN) add([m.label.toLowerCase(), 'Higher', 'Lower'], known.slice(-half), known.slice(0, half));
  }
  return out.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
}
function trend(length) {
  const weekly = length > 30, n = weekly ? Math.min(26, Math.ceil(length / 7)) : length, step = weekly ? 7 : 1;
  const items = Array.from({ length: n }, (_, i) => {
    const end = addDays(today(), (i - n + 1) * step), days = range(addDays(end, 1 - step), end).filter(ratingOf), v = days.length ? avg(days) : null, name = weekly ? `Week to ${fmt(end, { day: 'numeric', month: 'short' })}` : fmt(end, { weekday: 'short', day: 'numeric', month: 'short' });
    return { key: end, tick: i === n - 1 ? 'Now' : fmt(end, { day: 'numeric', month: 'short' }), n: v, kind: v ? `heat${Math.round(v)}` : '', say: v ? `${name}: ${weekly ? `${one(v)} over ${plural(days.length, 'rated day')}` : levelName(v)}` : `${name}: not rated` };
  });
  return columns({ id: 'trend', items, top: 5, summary: weekly ? 'Average for each week. Full height is 5 out of 5.' : 'Full height is 5 out of 5.' });
}
const bar = (label, value, n) => h('div', { class: 'barrow' }, h('span', {}, label), h('div', { class: 'track' }, value > 0 && h('div', { class: `fill heat${Math.round(value)}`, vars: { pct: (value / 5) * 100 + '%' } })), h('span', { class: 'count' }, value ? one(value) : '–', h('span', { class: 'meta' }, ` ${plural(n, 'day')}`)));

function daysReport(span, length) {
  const days = span.filter(ratingOf), before = range(addDays(span[0], -length), addDays(span[0], -1)).filter(ratingOf);
  if (!days.length) return null;
  const gap = before.length >= MIN && days.length >= MIN ? avg(days) - avg(before) : null, good = days.filter(d => ratingOf(d) >= 4).length, split = pairs(days), strong = split.filter(p => Math.abs(p.gap) >= 0.4);
  const by = [0, 1, 2, 3, 4, 5, 6].map(w => days.filter(d => weekday(d) === w)).filter(l => l.length >= 3).sort((a, b) => avg(b) - avg(a));
  return {
    gap, average: avg(days), line: days.length < MIN ? `${plural(days.length, 'day')} rated so far.` : `Your days average ${one(avg(days))} out of 5${gap === null ? '' : Math.abs(gap) < 0.2 ? ', about the same as before' : `, ${gap > 0 ? 'up' : 'down'} from ${one(avg(before))}`}.`,
    facts: [`${good} of ${days.length} rated days were ${levelName(4).toLowerCase()} or ${levelName(5).toLowerCase()}.`, by.length > 2 && avg(by[0]) - avg(by.at(-1)) >= 0.5 && `${fmt(by[0][0], { weekday: 'long' })}s go best (${one(avg(by[0]))}) and ${fmt(by.at(-1)[0], { weekday: 'long' })}s are hardest (${one(avg(by.at(-1)))}).`],
    chart: () => trend(length),
    more: () => strong.length > 0 && h('div', { class: 'block' }, h('h3', {}, 'What goes with better days'), h('p', { class: 'meta' }, 'These happen together. One may not cause the other.'), strong.slice(0, 3).map(p => h('div', { class: 'pair' }, h('h4', {}, p.say[0].charAt(0).toUpperCase() + p.say[0].slice(1)), bar(p.say[1], p.a, p.na), bar(p.say[2], p.b, p.nb)))),
  };
}
// What the app can tell you later, for people who have just started.
function comingLater(age) {
  const rated = all('day').filter(d => d.rating).length, has = id => enabled().some(m => m.id === id);
  return [
    rated < 8 && `Rate ${plural(8 - rated, 'more day')} to see what your better days have in common.`, age < 14 && `In ${plural(14 - age, 'day')} you can compare this week with the one before.`,
    has('goals') && !all('journey').length && 'Add a long-term goal and this page will follow how it’s going.', has('training') && !all('workout').length && 'Log a training session to see your points add up.', has('shopping') && counting() && !all('eat').length && 'Log a few meals to see your usual kcal and macros.',
  ].filter(Boolean).slice(0, 3);
}

register({
  id: 'insights', name: 'Insights', about: 'What the tea leaves say, except it’s your own numbers.',
  view() {
    const age = daysBetween(firstDay(), today()) + 1, spans = SPANS.filter(([, , from]) => age >= from), length = spans.some(([n]) => n === ui.span) ? ui.span : spans.at(-1)[0] > 30 ? 30 : spans.at(-1)[0];
    const span = range(addDays(today(), 1 - Math.min(length, Math.max(7, age))), today()), chapters = [];
    for (const m of enabled()) { const r = m.id === 'rating' ? daysReport(span, span.length) : m.report?.(span); if (r) chapters.push({ id: m.id, name: m.id === 'rating' ? 'Your days' : moduleName(m), ...r }); }
    // Goals first, then whatever needs a look, then the rest in your own menu order.
    chapters.sort((a, b) => (b.id === 'goals') - (a.id === 'goals') || (b.id === 'rating') - (a.id === 'rating') || !!b.watch - !!a.watch);
    const open = chapters.find(c => c.id === ui.chapter), days = chapters.find(c => c.id === 'rating'), goals = chapters.find(c => c.id === 'goals'), next = enabled().flatMap(m => (m.insights ? m.insights() : [])).filter(t => t.next).slice(0, 3);
    const back = () => { ui.chapter = null; requestRender(); scrollTo(0, 0); };
    const picker = spans.length > 1 && h('div', { class: 'switch', role: 'group', 'aria-label': 'Time span' }, spans.map(([n, l]) => h('button', { 'aria-pressed': String(n === length), onclick: () => { ui.span = n; requestRender(); } }, l)));
    const facts = c => c.facts.filter(Boolean);
    if (open) return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('button', { onclick: back }, '‹ Insights'), picker), h('h2', {}, open.name), h('p', { class: 'headline' }, open.line), open.chart && h('div', { class: 'block' }, open.chart()), facts(open).length > 0 && h('ul', { class: 'facts' }, facts(open).map(f => h('li', {}, f))), open.more?.());
    const mood = !days || days.average === undefined ? null : days.gap > 0.2 ? 'Things are looking up.' : days.gap < -0.2 ? 'It’s been a harder stretch.' : days.average >= 3.5 ? 'You’re in a good place.' : 'Steady as it goes.';
    const headline = age < 7 || !chapters.length ? `Day ${age} together. Every entry makes this page smarter.` : [mood, goals?.line].filter(Boolean).join(' ') || chapters[0].line;
    const later = age < 30 ? comingLater(age) : [];
    return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Insights'), picker),
      h('p', { class: 'headline' }, headline),
      next.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Worth doing next'), h('ul', { class: 'says' }, next.map(t => h('li', {}, h('span', {}, t.text), h('button', { k: 'next' + t.text, onclick: () => { if (t.run) return t.run(); ui.view = t.go; requestRender(); scrollTo(0, 0); } }, t.label))))),
      chapters.length > 0 && h('section', { class: 'block' }, h('h3', {}, `The last ${plural(span.length, 'day')}`), h('div', { class: 'chapters' }, chapters.map(c => h('button', { onclick: () => { ui.chapter = c.id; requestRender(); scrollTo(0, 0); } }, h('span', { class: 'meta' }, c.name), h('strong', {}, c.line), facts(c)[0] && h('span', {}, facts(c)[0]))))),
      can('year.play') && h('div', { class: 'row block' }, h('button', { onclick: () => act('year.play') }, `Play your ${today().slice(0, 4)} so far`), today().slice(5) < '03-01' && h('button', { onclick: () => act('year.play', String(today().slice(0, 4) - 1)) }, `Look back at ${today().slice(0, 4) - 1}`)),
      later.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Coming as you go'), h('ul', { class: 'facts' }, later.map(t => h('li', {}, t)))));
  },
});
