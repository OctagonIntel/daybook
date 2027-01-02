// Training: log sessions and collect points each day. Points are minutes weighted by how hard it was.
import { register, all, on, set, newId, remove, settle, settings, h, ui, today, addDays, range, weekStart, fmt, toast, requestRender } from '../core.js';
import { columns, tile } from './chart.js';
import { earned, rewardSince } from './bao.js';

const EFFORT = { 1: 'Easy', 2: 'Solid', 3: 'Hard' };
const DEFAULTS = ['Run', 'Gym', 'Walk', 'Swim', 'Yoga', 'Hike'];
const points = w => Math.max(1, Math.round((w.minutes * (w.effort + 1)) / 10)); // 30 easy minutes = 6, solid = 9, hard = 12
export const pointsOn = date => on('workout', date).reduce((t, w) => t + points(w), 0);
const aim = () => Number(settings().trainAim) || 10;
const activeDays = () => new Set(all('workout').map(w => w.date));

function form(date) {
  const k = 'train' + date, pick = ui.training ||= { kind: '', effort: 2 };
  const used = [...new Set([...all('workout').sort((a, b) => b.date.localeCompare(a.date)).map(w => w.kind), ...DEFAULTS])].slice(0, 7);
  const kind = h('input', { k: k + 'k', required: true, maxlength: 60, placeholder: 'e.g. Climbing', list: 'sports', value: pick.kind, onchange: () => { pick.kind = kind.value; requestRender(); } });
  const minutes = h('input', { k: k + 'm', type: 'number', min: 1, max: 1440, required: true, value: 30 });
  return h('form', {
    class: 'stack', onsubmit: e => {
      e.preventDefault();
      if (!kind.value.trim()) return;
      const before = earned(), had = pointsOn(date), w = { type: 'workout', date, kind: kind.value.trim(), minutes: Number(minutes.value), effort: pick.effort };
      pick.kind = ''; kind.value = '';
      settle(kind, minutes);
      set(newId('workout'), w);
      rewardSince(before, 'Five days of training!', null);
      if (had < aim() && had + points(w) >= aim()) toast(`+${points(w)} points. That’s your daily points done.`); else toast(`+${points(w)} points`);
    },
  }, h('datalist', { id: 'sports' }, used.map(u => h('option', { value: u }))),
  h('div', { class: 'chips' }, used.map(u => h('button', { type: 'button', 'aria-pressed': String(pick.kind === u), onclick: () => { pick.kind = u; kind.value = u; settle(kind); requestRender(); } }, u))),
  h('div', { class: 'trainrow' }, h('label', {}, 'Activity', kind), h('label', {}, 'Minutes', minutes)),
  h('div', { class: 'row' }, h('div', { class: 'switch', role: 'group', 'aria-label': 'Effort' }, Object.entries(EFFORT).map(([n, l]) => h('button', { type: 'button', 'aria-pressed': String(pick.effort === Number(n)), onclick: () => { pick.effort = Number(n); requestRender(); } }, l))), h('button', { class: 'primary' }, 'Log session')));
}
const sessions = list => h('ul', { class: 'list' }, list.map(w => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, w.kind), h('span', { class: 'meta' }, `${w.minutes} min, ${EFFORT[w.effort].toLowerCase()}`))), h('span', { class: 'count' }, `+${points(w)}`), h('button', { class: 'quiet', 'aria-label': `Remove ${w.kind}`, onclick: () => remove([w.id], `${w.kind} removed`) }, '×'))));
function chart(days) {
  const list = days.map(d => ({ d, n: pointsOn(d) })), total = list.reduce((t, x) => t + x.n, 0);
  return columns({ id: 'train', aim: { n: aim(), text: `Daily points ${aim()}` }, items: list.map(x => ({ key: x.d, tick: x.d === today() ? 'Today' : fmt(x.d, { day: 'numeric', month: 'short' }), n: x.n || null, kind: (x.n >= aim() ? 'met ' : '') + (x.d === today() ? 'current' : ''), say: `${x.d === today() ? 'Today' : fmt(x.d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${x.n ? `${x.n} points` : 'rest day'}` })), summary: `${total} points over ${days.length} days` });
}

register({
  id: 'training', name: 'Training', about: 'From a walk round the harbour to a proper sweat. It all earns points.',
  signals: [{ id: 'training.done', label: 'Training sessions', insight: 'Trained', count: d => on('workout', d).length }, { id: 'training.aim', label: 'Days with full training points', goalOnly: true, count: d => (pointsOn(d) >= aim() ? 1 : 0) }],
  measures: [{ id: 'training.points', label: 'Training points a day', value: d => pointsOn(d), show: n => n.toFixed(0) }],
  actions: { 'training.days': () => activeDays().size },
  marks: date => on('workout', date).map(w => ({ kind: 'training', text: w.kind, done: true })),
  brief: date => { const n = pointsOn(date); return n ? `${n} of ${aim()} points` : 'Log a session'; },
  day: date => [on('workout', date).length > 0 && sessions(on('workout', date)), form(date)],
  report(days) {
    const active = days.filter(d => on('workout', d).length);
    if (!active.length) return null;
    const list = active.flatMap(d => on('workout', d)), minutes = list.reduce((t, w) => t + w.minutes, 0), by = new Map();
    for (const w of list) by.set(w.kind, (by.get(w.kind) || 0) + 1);
    const top = [...by].sort((a, b) => b[1] - a[1])[0], full = days.filter(d => pointsOn(d) >= aim()).length, weeks = Math.max(1, days.length / 7);
    return {
      line: `${active.length} training ${active.length === 1 ? 'day' : 'days'}, ${(minutes / 60).toFixed(1)} hours in total.`,
      facts: [`You hit your daily points on ${full} of ${days.length} days.`, `Most often: ${top[0]}, ${top[1]} ${top[1] === 1 ? 'time' : 'times'}.`, days.length >= 14 && `That’s about ${(active.length / weeks).toFixed(1)} training days a week.`],
      chart: () => chart(days.slice(-14)),
    };
  },
  view() {
    const now = pointsOn(today()), week = range(weekStart(today()), today()), list = all('workout').filter(w => w.date <= today()).sort((a, b) => b.date.localeCompare(a.date));
    return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Training')),
      h('div', { class: 'tiles' }, tile(`${now} of ${aim()}`, 'points today'), tile(String(week.reduce((t, d) => t + pointsOn(d), 0)), 'points this week'), tile(String(week.filter(d => on('workout', d).length).length), 'training days this week')),
      form(today()), h('section', { class: 'block' }, h('h3', {}, 'Last two weeks'), chart(range(addDays(today(), -13), today()))),
      list.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Recent sessions'), [...new Set(list.map(w => w.date))].slice(0, 5).map(d => h('div', {}, h('p', { class: 'meta' }, d === today() ? 'Today' : fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })), sessions(on('workout', d))))));
  },
});
