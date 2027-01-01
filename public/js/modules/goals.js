// Goals: a target, counted by hand or by any signal another module offers.
import { register, all, get, set, newId, remove, settle, h, ui, today, fmt, range, weekStart, addDays, monthStart, monthEnd, signals, can, act, toast, requestRender } from '../core.js';
import { timeline, standing } from './goal-timeline.js';

const PERIODS = { day: 'each day', week: 'each week', month: 'each month', year: 'each year', once: 'in total' };
const checks = (date, goal) => (goal ? get(`check:${goal.id}:${date}`)?.n || 0 : all('check').filter(c => c.date === date).reduce((t, c) => t + (c.n || 0), 0));
const signalOf = goal => signals().find(s => s.id === goal.signal);
const goals = () => all('goal').sort((a, b) => a.title.localeCompare(b.title));

function span(goal, date) {
  switch (goal.period) {
    case 'day': return [date, date];
    case 'week': return [weekStart(date), addDays(weekStart(date), 6)];
    case 'month': return [monthStart(date), monthEnd(date)];
    case 'year': return [date.slice(0, 4) + '-01-01', date.slice(0, 4) + '-12-31'];
    default: return [goal.start, goal.due || (date > today() ? date : today())];
  }
}
function progress(goal, date) {
  const s = signalOf(goal);
  if (!s) return null; // the module it counts from is switched off
  const [a, b] = span(goal, date);
  return range(a, b).reduce((t, d) => t + s.count(d, goal), 0);
}
const check = (goal, date, by) => set(`check:${goal.id}:${date}`, { type: 'check', date, n: Math.max(0, checks(date, goal) + by) });

function meter(goal, date) {
  const n = progress(goal, date);
  if (n === null) return h('p', { class: 'meta' }, 'Paused: the module it counts from is switched off.');
  const pct = Math.min(100, (n / goal.target) * 100);
  return h('div', { class: 'meterrow' },
    h('div', { class: 'meter' + (n >= goal.target ? ' full' : ''), role: 'progressbar', 'aria-label': goal.title, 'aria-valuemin': 0, 'aria-valuemax': goal.target, 'aria-valuenow': Math.min(n, goal.target), vars: { pct: pct + '%' } }),
    h('span', { class: 'count' }, `${n} of ${goal.target}`));
}
const stepper = (goal, date) => goal.signal === 'goals.check' && h('div', { class: 'stepper' },
  h('button', { 'aria-label': `One less: ${goal.title}`, disabled: !checks(date, goal), onclick: () => check(goal, date, -1) }, '−'),
  h('button', { 'aria-label': `One more: ${goal.title}`, onclick: () => check(goal, date, 1) }, '+'));

function form(goal) {
  const k = goal?.id || 'newgoal';
  const title = h('input', { k: k + 't', required: true, maxlength: 120, placeholder: 'e.g. Go for a run', value: goal?.title || '' });
  const target = h('input', { k: k + 'n', type: 'number', min: 1, max: 100000, required: true, value: goal?.target || 3 });
  const period = h('select', { k: k + 'p', value: goal?.period || 'week' }, Object.entries(PERIODS).map(([v, l]) => h('option', { value: v }, l)));
  const options = signals().map(s => h('option', { value: s.id }, s.label));
  if (goal && !signalOf(goal)) options.push(h('option', { value: goal.signal }, 'Module switched off'));
  const signal = h('select', { k: k + 's', value: goal?.signal || 'goals.check' }, options);
  const due = h('input', { k: k + 'd', type: 'date', value: goal?.due || '' });
  return h('form', {
    class: 'goalform', onsubmit: e => {
      e.preventDefault();
      if (!title.value.trim()) return;
      const patch = { type: 'goal', title: title.value.trim(), target: Number(target.value), period: period.value, signal: signal.value, due: due.value };
      if (!goal) { patch.start = today(); title.value = ''; target.value = 3; period.value = 'week'; signal.value = 'goals.check'; due.value = ''; }
      settle(title, target, period, signal, due);
      ui.edit = null;
      set(goal?.id || newId('goal'), patch);
    },
  },
    h('label', { class: 'full' }, 'Goal', title),
    h('label', {}, 'Target', target), h('label', {}, 'Counted', period),
    h('label', {}, 'What counts', signal), h('label', {}, 'Finish by (optional)', due),
    h('div', { class: 'row full' }, h('button', { class: 'primary' }, goal ? 'Save goal' : 'Add goal'),
      goal && h('button', { type: 'button', onclick: () => { ui.edit = null; requestRender(); } }, 'Cancel'),
      goal && h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; remove([goal.id], 'Goal deleted'); } }, 'Delete')));
}

register({
  id: 'goals', name: 'Goals', about: 'Targets that count by themselves from your plans, meals and ratings.',
  signals: [{ id: 'goals.check', label: 'I’ll count it myself', insight: 'Goal progress logged', count: checks }],
  actions: { 'goals.list': goals },
  insights() {
    const out = [], word = { day: 'days', week: 'weeks', month: 'months', year: 'years' };
    for (const g of goals()) {
      const n = progress(g, today());
      if (n === null) continue;
      const s = standing(g, n, span(g, today()));
      if (s.state === 'behind') out.push({ next: true, text: `${g.title} is behind pace: ${n} of ${g.target}, ${s.left ? `${s.left} ${s.left === 1 ? 'day' : 'days'} left` : 'last day'}.`, label: 'Open Goals', go: 'goals' });
      if (!word[g.period]) continue;
      let run = 0;
      for (let d = addDays(span(g, today())[0], -1); d >= g.start && run < 60 && progress(g, d) >= g.target; d = addDays(span(g, d)[0], -1)) run++;
      if (run >= 2) out.push({ weight: 3, text: `${g.title}: target met ${run}${run === 60 ? '+' : ''} ${word[g.period]} in a row.` });
    }
    return out;
  },
  marks: date => goals().filter(g => g.signal === 'goals.check' && checks(date, g)).map(g => ({ kind: 'goal', text: g.title, done: true })),
  day(date) {
    const list = goals().filter(g => g.period !== 'once' || (date >= g.start && (!g.due || date <= g.due)));
    return list.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Goals'),
      h('ul', { class: 'goals' }, list.map(g => h('li', {}, h('div', { class: 'goaltext' }, h('span', { class: 'title' }, g.title, h('span', { class: 'meta' }, ' ' + PERIODS[g.period])), meter(g, date)), stepper(g, date)))));
  },
  view() {
    const now = today();
    return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Goals')),
      goals().length ? h('ul', { class: 'goals big' }, goals().map(g => ui.edit === g.id ? h('li', { class: 'editing' }, form(g)) : h('li', {},
        h('div', { class: 'goaltext' },
          h('span', { class: 'title' }, g.title),
          h('span', { class: 'meta' }, [`${g.target} ${PERIODS[g.period]}`, g.signal !== 'goals.check' && signalOf(g)?.label, g.due && `by ${fmt(g.due, { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · ')),
          signalOf(g) ? timeline(g, span, progress, d => signalOf(g).count(d, g)) : meter(g, now),
          h('div', { class: 'row' },
            h('button', { 'aria-label': `Edit ${g.title}`, onclick: () => { ui.edit = g.id; requestRender(); } }, 'Edit'),
            can('plans.add') && h('button', {
              'aria-label': `Plan ${g.title} for today`, onclick: () => {
                act('plans.add', { title: g.title, date: now, goal: g.id });
                toast(g.signal === 'plans.linked' ? 'Added to today’s plans. Ticking it off moves this goal.' : 'Added to today’s plans');
              },
            }, 'Plan it today'))),
        stepper(g, now)))) : h('p', { class: 'empty' }, 'No goals yet. Set one below and it will show on every day it applies to.'),
      h('section', { class: 'block' }, h('h3', {}, 'New goal'), form()));
  },
});
