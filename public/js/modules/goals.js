// Goals: long-term ones live in journeys.js. Here are the smaller weekly and monthly targets, counted by hand or by any signal another module offers.
import { register, all, get, set, newId, remove, settle, h, ui, today, fmt, range, weekStart, addDays, monthStart, monthEnd, signals, can, act, toast, requestRender } from '../core.js';
import { timeline, standing } from './goal-timeline.js';
import { topicOfGoal } from '../topics.js';
import { journeyPage, journeys, status, steps, dueOn, finishOn, dayList, away, tickStep } from './journeys.js';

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
  const period = h('select', { k: k + 'p', value: goal?.period || 'week' }, Object.entries(PERIODS).filter(([v]) => v !== 'day' || goal?.period === 'day').map(([v, l]) => h('option', { value: v }, l)));
  const options = signals().filter(s => !s.watchOnly).map(s => h('option', { value: s.id }, s.label));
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
      ui.edit = null; ui.open.newtarget = false;
      set(goal?.id || newId('goal'), patch);
    },
  },
    h('label', { class: 'full' }, 'What', title),
    h('label', {}, 'Target', target), h('label', {}, 'Counted', period),
    h('label', {}, 'What counts', signal), h('label', {}, 'Finish by (optional)', due),
    h('div', { class: 'row full' }, h('button', { class: 'primary' }, goal ? 'Save target' : 'Add target'),
      h('button', { type: 'button', onclick: () => { ui.edit = null; ui.open.newtarget = false; requestRender(); } }, 'Cancel'),
      goal && h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; remove([goal.id], 'Target deleted'); } }, 'Delete')));
}

register({
  id: 'goals', name: 'Goals', about: 'The long road with its stops marked, and small targets that count themselves.',
  signals: [{ id: 'goals.check', label: 'I’ll count it myself', insight: 'Goal progress logged', count: checks }],
  actions: { 'goals.list': goals, 'goals.steps': steps, 'goals.finish': tickStep },
  insights() {
    const out = [], word = { day: 'days', week: 'weeks', month: 'months', year: 'years' };
    for (const g of journeys().filter(g => !g.done)) {
      const s = status(g);
      if (s.late.length) out.push({ next: true, text: `${g.title}: “${s.late[0].title}” was due ${away(s.late[0].date)}.`, label: 'Open Goals', go: 'goals' });
      else if (s.next?.date && s.next.date <= addDays(today(), 7)) out.push({ next: true, text: `${g.title}: “${s.next.title}” is due ${away(s.next.date)}.`, label: 'Open Goals', go: 'goals' });
      else if (!s.steps.length) out.push({ next: true, text: `${g.title} has no steps yet. Even one makes it easier to start.`, label: 'Add one', go: 'goals' });
    }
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
  report(days) {
    const list = journeys(), small = goals();
    if (!list.length && !small.length) return null;
    const open = list.filter(g => !g.done), late = open.filter(g => status(g).state === 'late'), done = steps().filter(s => s.done && s.done >= days[0]), timed = done.filter(s => s.date), onTime = timed.filter(s => s.done <= s.date).length;
    const met = small.filter(g => standing(g, progress(g, today()) || 0, span(g, today())).state === 'done').length;
    return {
      watch: late.length > 0,
      line: open.length ? (late.length ? `${late.map(g => g.title).join(' and ')} ${late.length === 1 ? 'needs' : 'need'} a nudge.` : `${open.length === 1 ? open[0].title : `All ${open.length} long-term goals`} ${open.length === 1 ? 'is' : 'are'} on track.`) : small.length ? `${met} of ${small.length} targets met this period.` : 'Every long-term goal is achieved.',
      facts: [
        done.length > 0 && `You finished ${done.length} ${done.length === 1 ? 'step' : 'steps'}${timed.length ? `, ${onTime} on time` : ''}.`,
        ...open.slice(0, 4).map(g => { const s = status(g), all = s.steps.length; return `${g.title}: ${all ? `${s.done.length} of ${all} steps, ` : ''}${g.due ? `finish ${away(g.due)}` : 'no date yet'}. ${s.next ? `Next: ${s.next.title}.` : ''}`; }),
        small.length > 0 && open.length > 0 && `${met} of ${small.length} weekly or monthly targets met so far.`,
      ],
    };
  },
  marks: date => [...finishOn(date).map(g => ({ kind: 'goal', tint: topicOfGoal(g)?.tint, text: g.title, done: !!g.done, big: true })), ...dueOn(date).map(s => ({ kind: 'goal', tint: topicOfGoal(get(s.goal))?.tint, text: s.title, done: !!s.done })), ...goals().filter(g => g.signal === 'goals.check' && checks(date, g)).map(g => ({ kind: 'target', text: g.title, done: true }))],
  brief(date) {
    const due = dueOn(date).length + finishOn(date).length, n = goals().length;
    return due ? `${due} due` : n ? `${n} ${n === 1 ? 'target' : 'targets'}` : null;
  },
  urgent: date => dueOn(date).length + finishOn(date).length > 0,
  day(date) {
    const list = goals().filter(g => g.period !== 'once' || (date >= g.start && (!g.due || date <= g.due)));
    return [dayList(date), list.length > 0 && h('ul', { class: 'goals' }, list.map(g => h('li', {}, h('div', { class: 'goaltext' }, h('span', { class: 'title' }, g.title, h('span', { class: 'meta' }, ' ' + PERIODS[g.period])), meter(g, date)), stepper(g, date))))];
  },
  view() {
    const now = today(), small = goals();
    const row = g => (ui.edit === g.id ? h('li', { class: 'editing' }, form(g)) : h('li', {},
      h('div', { class: 'goaltext' },
        h('button', { class: 'itemtext', k: 'target' + g.id, 'aria-expanded': String(!!ui.open[g.id]), onclick: () => { ui.open[g.id] = !ui.open[g.id]; requestRender(); } }, h('span', { class: 'title' }, g.title), h('span', { class: 'meta' }, [`${g.target} ${PERIODS[g.period]}`, g.signal !== 'goals.check' && signalOf(g)?.label, g.due && `by ${fmt(g.due, { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · '))),
        ui.open[g.id] && signalOf(g) ? [timeline(g, span, progress, d => signalOf(g).count(d, g)), h('div', { class: 'row' }, h('button', { class: 'quiet', 'aria-label': `Edit ${g.title}`, onclick: () => { ui.edit = g.id; requestRender(); } }, 'Edit'),
          can('plans.add') && h('button', { class: 'quiet', 'aria-label': `Plan ${g.title} for today`, onclick: () => { act('plans.add', { title: g.title, date: now, goal: g.id }); toast('Added to today’s plans'); } }, 'Plan it today'))] : meter(g, now)),
      stepper(g, now)));
    return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Goals'), journeys().length > 0 && !ui.adding && h('button', { onclick: () => { ui.adding = true; requestRender(); } }, 'New goal')),
      journeyPage(),
      h('details', { class: 'block', open: ui.open.targets ?? small.length > 0, ontoggle: e => { ui.open.targets = e.target.open; } }, h('summary', {}, 'Weekly and monthly targets'),
        h('p', { class: 'meta' }, 'Small things you want to do often, like training three times a week. Tap one for its timeline.'),
        small.length > 0 && h('ul', { class: 'goals big' }, small.map(row)),
        ui.open.newtarget ? form() : h('button', { onclick: () => { ui.open.newtarget = true; requestRender(); } }, 'New target')));
  },
});
