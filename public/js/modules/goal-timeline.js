// How a goal is going over time: progress against time left, then past periods or a running total.
import { h, ui, today, fmt, range, addDays, daysBetween, svg } from '../core.js';

const NAMES = { day: ['day', 'Today'], week: ['week', 'This week'], month: ['month', 'This month'], year: ['year', 'This year'] };
const SLOTS = { day: 14, week: 12, month: 12, year: 5 };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const short = d => fmt(d, { day: 'numeric', month: 'short' });

// 'done', 'ended', 'behind' or 'ok'; null when the goal has no finish to race.
export function standing(goal, n, [from, to]) {
  const now = today(), timed = goal.period !== 'day' && (goal.period !== 'once' || !!goal.due);
  const start = from > goal.start || goal.start > to ? from : goal.start; // a goal set midweek is judged from that day
  const total = Math.max(1, daysBetween(start, to) + 1), gone = Math.min(total, Math.max(0, daysBetween(start, now)));
  const left = daysBetween(now, to), met = n >= goal.target;
  return { timed, met, left, share: (gone + (left < 0 ? 0 : 0.5)) / total, state: met ? 'done' : !timed ? null : left < 0 ? 'ended' : n < Math.floor((goal.target * gone) / total) ? 'behind' : 'ok' };
}
const STATES = { done: 'Done', ended: 'Time’s up', behind: 'Behind pace', ok: 'On pace' };

// Two bars on one scale: when progress is longer than time, you're ahead.
function race(goal, n, [from, to]) {
  const { timed, met, left, share, state } = standing(goal, n, [from, to]);
  const line = (label, kind, pct, value) => [h('span', { class: 'meta' }, label),
    h('div', { class: 'racebar ' + kind, 'aria-hidden': 'true' }, h('i', { vars: { pct: Math.min(100, pct) + '%' } })), h('span', { class: 'count' }, value)];
  return h('div', { class: 'race' + (met ? ' met' : '') },
    line('Progress', 'done', (n / goal.target) * 100, `${n} of ${goal.target}${met ? ' ✓' : ''}`),
    timed && line('Time', 'time', share * 100, left < 0 ? `Ended ${short(to)}` : left ? `${plural(left, 'day')} left` : 'Last day'),
    timed && h('p', { class: 'pace' }, STATES[state]));
}

const numbers = (goal, head, rows) => {
  const key = 'numbers' + goal.id;
  return h('details', { open: ui.open[key], ontoggle: e => { ui.open[key] = e.target.open; } },
    h('summary', {}, 'See the numbers'),
    h('table', {}, h('thead', {}, h('tr', {}, head.map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, String(c))))))));
};

function periods(goal, span, count) {
  const [word, nowName] = NAMES[goal.period], max = SLOTS[goal.period];
  const first = span(goal, goal.start)[0], current = span(goal, today())[0];
  let starts = [current];
  while (starts.length < max && starts[0] > first) starts.unshift(span(goal, addDays(starts[0], -1))[0]);
  while (starts.length < max) {
    const next = addDays(span(goal, starts.at(-1))[1], 1);
    if (goal.due && next > goal.due) break;
    starts.push(next);
  }
  const name = d => goal.period === 'year' ? d.slice(0, 4) : goal.period === 'month' ? fmt(d, { month: 'short', year: 'numeric' }) : goal.period === 'week' ? `${short(d)} – ${short(addDays(d, 6))}` : short(d);
  const tick = d => goal.period === 'year' ? d.slice(0, 4) : goal.period === 'month' ? fmt(d, { month: 'short' }) : short(d);
  const list = starts.map(d => ({ d, n: d > current ? null : count(goal, d) }));
  const at = starts.indexOf(current), past = list.slice(0, at), top = Math.max(goal.target, ...list.map(p => p.n || 0));
  if (!past.length) return h('p', { class: 'meta caption' }, `Your first ${word}. A chart of each ${word} starts here after this one.`);
  const say = p => `${p.d === current ? nowName : name(p.d)}: ${p.n === null ? 'still to come' : `${p.n} of ${goal.target}${p.n >= goal.target ? ', met' : ''}`}`;
  const summary = past.length ? `Met in ${past.filter(p => p.n >= goal.target).length} of the last ${plural(past.length, word)}` : '';
  const caption = h('p', { class: 'meta caption' }, summary);
  const show = p => { caption.textContent = p ? say(p) : summary; };
  return [
    h('div', { class: 'bars', onpointerleave: () => show(null) },
      h('div', { class: 'plot', vars: { goal: (goal.target / top) * 100 + '%' } },
        list.map(p => h('button', { class: 'slot' + (p.n === null ? ' later' : p.n >= goal.target ? ' met' : '') + (p.d === current ? ' current' : ''), k: `bar${goal.id}${p.d}`, 'aria-label': say(p), onpointerenter: () => show(p), onfocus: () => show(p), onclick: () => show(p) },
          p.n > 0 && h('i', { vars: { tall: (p.n / top) * 100 + '%' } }))),
        h('span', { class: 'aim', 'aria-hidden': 'true' }, `Target ${goal.target}`)),
      h('div', { class: 'ticks', 'aria-hidden': 'true' },
        at >= 3 && h('span', {}, tick(starts[0])),
        h('span', { class: 'here', vars: { shift: at < 2 ? '0%' : at > starts.length - 3 ? '-100%' : '-50%', edge: at < 2 ? (at / starts.length) * 100 + '%' : at > starts.length - 3 ? ((at + 1) / starts.length) * 100 + '%' : ((at + 0.5) / starts.length) * 100 + '%' } }, nowName),
        starts.length - at > 4 && h('span', { class: 'last' }, tick(starts.at(-1))))),
    caption,
    past.length > 0 && numbers(goal, [word[0].toUpperCase() + word.slice(1), 'Done', 'Target'], list.slice(0, at + 1).reverse().map(p => [name(p.d), p.n, goal.target])),
  ];
}

function running(goal, daily) {
  const now = today(), from = goal.start;
  const to = [goal.due || now, addDays(from, goal.due ? 1 : 6)].sort().at(-1);
  const days = range(from, to), until = Math.min(days.length - 1, Math.max(0, daysBetween(from, now)));
  let sum = 0;
  const totals = days.slice(0, until + 1).map(d => (sum += daily(d)));
  const top = Math.max(goal.target, sum), x = i => (i / (days.length - 1)) * 100, y = n => 100 - (n / top) * 100;
  const line = totals.map((n, i) => `${i ? `H${x(i)}V` : `M0 `}${y(n)}`).join('');
  const summary = goal.due ? 'The dashed line is an even pace to your finish date' : 'Your running total since you set this goal';
  const caption = h('p', { class: 'meta caption' }, summary);
  const cross = h('i', { class: 'cross', hidden: true });
  const stroke = { 'vector-effect': 'non-scaling-stroke', fill: 'none' };
  return [
    h('div', { class: 'bars' + (sum >= goal.target ? ' met' : '') },
      h('div', {
        class: 'plot line', role: 'img', 'aria-label': `Running total: ${sum} of ${goal.target} by ${short(days[until])}`, vars: { goal: (goal.target / top) * 100 + '%' },
        onpointermove: e => {
          const box = e.currentTarget.getBoundingClientRect(), i = Math.min(until, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (days.length - 1))));
          cross.hidden = false; cross.style.left = x(i) + '%';
          caption.textContent = `${days[i] === now ? 'Today' : short(days[i])}: ${totals[i]} of ${goal.target}`;
        },
        onpointerleave: () => { cross.hidden = true; caption.textContent = summary; },
      },
        svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
          svg('path', { class: 'area', d: `${line}V100H0Z` }),
          goal.due && svg('path', { class: 'even', d: `M0 100L100 ${y(goal.target)}`, ...stroke }),
          svg('path', { class: 'total', d: line, ...stroke })),
        cross, h('i', { class: 'dot', vars: { x: x(until) + '%', y: y(sum) + '%' } }),
        h('span', { class: 'aim', 'aria-hidden': 'true' }, `Target ${goal.target}`)),
      h('div', { class: 'ticks', 'aria-hidden': 'true' }, h('span', {}, short(from)), h('span', { class: 'last' }, to === now ? 'Today' : short(to)))),
    caption,
    sum > 0 && numbers(goal, ['Day', 'Added', 'Total'], days.slice(0, until + 1).map((d, i) => [short(d), totals[i] - (totals[i - 1] || 0), totals[i]]).filter(r => r[1]).reverse()),
  ];
}

// span(goal, date) gives a period's first and last day; count(goal, date) its total; daily(date) one day's count.
export function timeline(goal, span, count, daily) {
  return h('div', { class: 'timeline' }, race(goal, count(goal, today()), span(goal, today())),
    goal.period === 'once' ? running(goal, daily) : periods(goal, span, count));
}
