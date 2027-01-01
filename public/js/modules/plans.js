// Plans: one-off and repeating things to do, with or without a time.
import { register, today, addDays, range, fmt, toast, all, on, get, set, put, newId, remove, settle, weekday, daysBetween, monthEnd, h, ui, requestRender, act } from '../core.js';

const REPEATS = { '': 'Doesn’t repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month' };
const doneId = (p, date) => `done:${p.id}:${date}`;
export const isDone = (p, date) => !!get(doneId(p, date))?.on;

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

// Opens Google Calendar with the plan filled in, for you to save there. A one-off copy: later changes don't follow.
function google(p, date) {
  const start = p.repeat ? p.date : date, day = start.replaceAll('-', ''), rule = { daily: 'DAILY', weekdays: 'WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'WEEKLY', monthly: 'MONTHLY' }[p.repeat];
  const [hh, mm] = (p.time || '0:0').split(':').map(Number), end = hh === 23 ? `${addDays(start, 1).replaceAll('-', '')}T00${String(mm).padStart(2, '0')}00` : `${day}T${String(hh + 1).padStart(2, '0')}${String(mm).padStart(2, '0')}00`;
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: p.title, dates: p.time ? `${day}T${p.time.replace(':', '')}00/${end}` : `${day}/${addDays(start, 1).replaceAll('-', '')}`, ...(rule && { recur: 'RRULE:FREQ=' + rule }) });
}
function form(date, plan) {
  const k = plan ? plan.id : 'new' + date;
  const goals = act('goals.list') || [];
  const title = h('input', { k: k + 't', required: true, maxlength: 200, 'aria-label': 'Plan', placeholder: 'Add a plan', value: plan?.title || '' });
  const day = plan && h('input', { k: k + 'd', type: 'date', required: true, 'aria-label': plan.repeat ? 'First day' : 'Day', value: plan.date });
  const time = h('input', { k: k + 'h', type: 'time', 'aria-label': 'Time (optional)', value: plan?.time || '' });
  const repeat = h('select', { k: k + 'r', 'aria-label': 'Repeat', value: plan?.repeat || '' }, Object.entries(REPEATS).map(([v, l]) => h('option', { value: v }, l)));
  const goal = goals.length ? h('select', { k: k + 'g', 'aria-label': 'Counts toward goal', value: plan?.goal || '' }, h('option', { value: '' }, 'No goal'), goals.map(g => h('option', { value: g.id }, g.title))) : null;
  const bell = plan && h('input', { type: 'checkbox', k: k + 'q' });
  if (bell) bell.checked = !plan.quiet;
  const close = () => { ui.edit = null; requestRender(); };
  // A new plan starts as one line; the details appear once you tap it and stay until you change day.
  const expand = e => { if (!plan) { ui.open[k] = true; e.currentTarget.classList.remove('brief'); } };
  return h('form', {
    class: 'planform' + (plan || ui.open[k] ? '' : ' brief'), onfocusin: expand, onclick: expand,
    onsubmit: e => {
      e.preventDefault();
      if (!title.value.trim()) return;
      const patch = { type: 'plan', title: title.value.trim(), time: time.value, repeat: repeat.value, goal: goal ? goal.value : plan?.goal || '', date: day ? day.value : date, ...(bell && { quiet: !bell.checked }) };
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
    plan && h('label', { class: 'tick' }, bell, 'Remind me'),
    plan && h('div', { class: 'row' },
      h('button', { type: 'button', onclick: close }, 'Cancel'),
      h('a', { class: 'button', href: google(plan, date), target: '_blank', rel: 'noopener noreferrer' }, 'Add to Google Calendar'),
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
  report(days) {
    const per = days.filter(d => d < today()).map(d => ({ d, all: plansOn(d).length, done: doneCount(d) })), sum = (l, k) => l.reduce((t, x) => t + x[k], 0), total = sum(per, 'all');
    if (!total) return null;
    const share = Math.round((sum(per, 'done') / total) * 100), byDay = [0, 1, 2, 3, 4, 5, 6].map(w => per.filter(x => weekday(x.d) === w)).filter(l => sum(l, 'all') >= 3).sort((a, b) => sum(b, 'done') / sum(b, 'all') - sum(a, 'done') / sum(a, 'all'));
    return { line: `You finished ${sum(per, 'done')} of ${total} plans (${share}%).`, facts: [byDay.length > 1 && `${fmt(byDay[0][0].d, { weekday: 'long' })} is your strongest day, ${fmt(byDay.at(-1)[0].d, { weekday: 'long' })} the one where plans slip.`, share < 40 && total >= 10 && 'Planning fewer things a day may make them easier to finish.'] };
  },
  insights() {
    const out = [], days = range(addDays(today(), -30), addDays(today(), -1));
    const open = days.slice(-7).flatMap(d => on('plan', d).filter(p => !p.repeat && !isDone(p, d)));
    if (open.length) out.push({
      next: true, text: `${open.length} ${open.length === 1 ? 'plan' : 'plans'} from the last week still open: ${open.slice(0, 3).map(p => p.title).join(', ')}${open.length > 3 ? '…' : ''}.`, label: 'Move to today',
      run: () => {
        const old = open.map(p => ({ id: p.id, patch: { date: p.date } }));
        put(...open.map(p => ({ id: p.id, patch: { date: today() } })));
        toast('Moved to today', () => put(...old));
      },
    });
    return out;
  },
  marks: date => plansOn(date).map(p => ({ kind: 'plan', text: (p.time ? p.time + ' ' : '') + p.title, done: isDone(p, date) })),
  open: true,
  day(date) {
    const plans = plansOn(date);
    return [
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
      form(date)];
  },
});
