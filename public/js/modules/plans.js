// Plans: one-off and repeating things to do, with or without a time.
import { register, all, on, get, set, put, newId, remove, settle, weekday, daysBetween, monthEnd, h, ui, requestRender, act } from '../core.js';

const REPEATS = { '': 'Doesn’t repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month' };
const doneId = (p, date) => `done:${p.id}:${date}`;
const isDone = (p, date) => !!get(doneId(p, date))?.on;

function falls(p, date) {
  if (date < p.date || p.skip?.includes(date)) return false;
  if (date === p.date) return true;
  switch (p.repeat) {
    case 'daily': return true;
    case 'weekdays': return weekday(date) % 6 !== 0;
    case 'weekly': return daysBetween(p.date, date) % 7 === 0;
    case 'monthly': return date.slice(8) === p.date.slice(8) || (date === monthEnd(date) && date.slice(8) < p.date.slice(8));
    default: return false;
  }
}
export function plansOn(date) {
  return [...on('plan', date).filter(p => !p.repeat), ...all('plan').filter(p => p.repeat)]
    .filter(p => falls(p, date))
    .sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || a.title.localeCompare(b.title));
}
const doneCount = (date, goal) => plansOn(date).filter(p => isDone(p, date) && (!goal || p.goal === goal.id)).length;

function form(date, plan) {
  const k = plan ? plan.id : 'new' + date;
  const goals = act('goals.list') || [];
  const title = h('input', { k: k + 't', required: true, maxlength: 200, 'aria-label': 'Plan', placeholder: 'Add a plan', value: plan?.title || '' });
  const day = plan && h('input', { k: k + 'd', type: 'date', required: true, 'aria-label': plan.repeat ? 'First day' : 'Day', value: plan.date });
  const time = h('input', { k: k + 'h', type: 'time', 'aria-label': 'Time (optional)', value: plan?.time || '' });
  const repeat = h('select', { k: k + 'r', 'aria-label': 'Repeat', value: plan?.repeat || '' }, Object.entries(REPEATS).map(([v, l]) => h('option', { value: v }, l)));
  const goal = goals.length ? h('select', { k: k + 'g', 'aria-label': 'Counts toward goal', value: plan?.goal || '' }, h('option', { value: '' }, 'No goal'), goals.map(g => h('option', { value: g.id }, g.title))) : null;
  const close = () => { ui.edit = null; requestRender(); };
  // A new plan starts as one line; the details appear once you tap it and stay until you change day.
  const expand = e => { if (!plan) { ui.open[k] = true; e.currentTarget.classList.remove('brief'); } };
  return h('form', {
    class: 'planform' + (plan || ui.open[k] ? '' : ' brief'), onfocusin: expand, onclick: expand,
    onsubmit: e => {
      e.preventDefault();
      if (!title.value.trim()) return;
      const patch = { type: 'plan', title: title.value.trim(), time: time.value, repeat: repeat.value, goal: goal ? goal.value : plan?.goal || '', date: day ? day.value : date };
      if (!plan) { title.value = ''; time.value = ''; repeat.value = ''; if (goal) goal.value = ''; }
      settle(...[title, time, repeat, goal, day].filter(Boolean));
      ui.edit = null;
      // Moving a single ticked plan to another day keeps its tick.
      if (plan && !plan.repeat && plan.date !== patch.date && isDone(plan, plan.date)) put({ id: doneId(plan, patch.date), patch: { type: 'done', on: true } });
      set(plan ? plan.id : newId('plan'), patch);
    },
  },
    title,
    h('div', { class: 'row' }, day, time, repeat, goal, h('button', { class: 'primary' }, plan ? 'Save' : 'Add')),
    plan && h('div', { class: 'row' },
      h('button', { type: 'button', onclick: close }, 'Cancel'),
      plan.repeat && h('button', { type: 'button', onclick: () => { ui.edit = null; set(plan.id, { skip: [...(plan.skip || []), date] }); } }, 'Skip this day'),
      h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; remove([plan.id], plan.repeat ? 'Deleted every repeat of this plan' : 'Plan deleted'); } }, plan.repeat ? 'Delete all repeats' : 'Delete')));
}

register({
  id: 'plans', name: 'Plans', about: 'Things to do, with times, repeats and links to goals.',
  signals: [
    { id: 'plans.linked', label: 'Plans linked to this goal', goalOnly: true, count: (d, goal) => doneCount(d, goal) },
    { id: 'plans.done', label: 'Plans completed', count: d => doneCount(d) },
  ],
  actions: {
    'plans.add': ({ id, ...plan }) => set(id || newId('plan'), { type: 'plan', time: '', repeat: '', goal: '', deleted: false, ...plan }),
  },
  marks: date => plansOn(date).map(p => ({ kind: 'plan', text: (p.time ? p.time + ' ' : '') + p.title, done: isDone(p, date) })),
  day(date) {
    const plans = plansOn(date);
    return h('section', { class: 'block' },
      h('h3', {}, 'Plans'),
      plans.length > 0 && h('ul', { class: 'list' }, plans.map(p => {
        if (ui.edit === p.id) return h('li', { class: 'editing' }, form(date, p));
        const done = isDone(p, date);
        const goal = p.goal && act('goals.list')?.find(g => g.id === p.goal);
        const box = h('input', { type: 'checkbox', k: 'tick' + p.id, 'aria-label': `Done: ${p.title}`, onchange: e => set(doneId(p, date), { type: 'done', on: e.target.checked }) });
        box.checked = done;
        return h('li', { class: done ? 'done' : '' }, box,
          h('button', { class: 'itemtext', k: 'edit' + p.id, title: 'Edit', onclick: () => { ui.edit = p.id; requestRender(); } },
            h('span', { class: 'title' }, p.title),
            h('span', { class: 'meta' }, [p.time, p.repeat && REPEATS[p.repeat], goal && 'Goal: ' + goal.title].filter(Boolean).join(' · '))));
      })),
      form(date));
  },
});
