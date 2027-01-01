// Plans: one-off and repeating things to do, with or without a time.
import { register, today, addDays, range, fmt, toast, all, on, get, set, put, newId, remove, settle, weekday, daysBetween, monthEnd, h, ui, requestRender, act, enabled } from '../core.js';
import * as s from '../sharing.js';
import { writePlan } from '../plan-share.js';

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
// Plans others share with you, or you with them. Your own tick, bell and goal stay yours, in a small record beside it.
const withShared = () => enabled().some(m => m.id === 'shared');
const shared = () => (withShared() ? s.sharedPlans().map(p => { const own = get('own:' + p.id); return own ? { ...p, quiet: own.quiet, goal: own.goal || '' } : p; }) : []);
export const planBy = id => get(id) || shared().find(p => p.id === id);
export function plansOn(date) {
  return [...on('plan', date).filter(p => !p.repeat), ...all('plan').filter(p => p.repeat), ...shared()]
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
const busy = async fn => { if (ui.sharing) return; ui.sharing = true; requestRender(); try { await fn(); } finally { ui.sharing = false; requestRender(); } };
// Saves a shared plan, or turns one of yours into one. Needs a connection, so nobody's change gets lost.
const shareIt = (plan, v, own, who) => busy(async () => {
  const t = plan.shared, id = t?.id || crypto.randomUUID(), body = writePlan(v), title = v.title.slice(0, 120);
  if (!t || body !== writePlan(plan) || title !== plan.title) {
    const r = await s.ask('save', { thing: id, kind: 'plan', title, body, base: t?.rev || 0 });
    if (r === undefined) return;
    if (!r) return toast('Someone changed this plan just now. Have another look.');
  }
  if (who && (!t || t.mine) && String([...who].sort()) !== String([...(t?.people || [])].sort()) && await s.ask('with', { thing: id, people: who }) === undefined && !t) { await s.ask('leave', { thing: id }); return; }
  const key = 'sh:' + id, ops = own ? [{ id: 'own:' + key, patch: { type: 'own', ...own } }] : [];
  if (!t) { ops.push({ id: plan.id, patch: { deleted: true, moved: key } }); for (const d of all('done')) if (d.on && d.id.startsWith(`done:${plan.id}:`)) ops.push({ id: `done:${key}:${d.id.slice(-10)}`, patch: { type: 'done', on: true } }); }
  else if (!v.repeat && plan.date !== v.date && isDone(plan, plan.date)) ops.push({ id: doneId(plan, v.date), patch: { type: 'done', on: true } });
  if (ops.length) put(...ops);
  ui.edit = null; toast(t ? 'Saved for everyone' : 'It’s on both calendars now');
});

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
  const t = plan?.shared, people = plan && withShared() && s.mine() ? s.people().filter(p => p.state === 'on') : [], picked = people.map(p => { const b = h('input', { type: 'checkbox', k: k + 'p' + p.id, disabled: !!ui.sharing || (t && !t.mine) }); b.checked = !!t?.people.includes(p.id); return [p, b]; });
  const close = () => { ui.edit = null; requestRender(); };
  // A new plan starts as one line; the details appear once you tap it and stay until you change day.
  const expand = e => { if (!plan) { ui.open[k] = true; e.currentTarget.classList.remove('brief'); } };
  return h('form', {
    class: 'planform' + (plan || ui.open[k] ? '' : ' brief'), onfocusin: expand, onclick: expand,
    onsubmit: e => {
      e.preventDefault();
      if (!title.value.trim()) return;
      const who = picked.filter(([, b]) => b.checked).map(([p]) => p.id);
      if (t || who.length) return shareIt(plan, { title: title.value.trim(), time: time.value, repeat: repeat.value, date: day.value, skip: plan.skip || [] }, { quiet: !bell.checked, goal: goal ? goal.value : plan.goal || '' }, who);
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
    people.length > 0 && (!t || t.mine) && h('div', { class: 'sharewith' }, h('p', { class: 'meta' }, 'Also on the calendar of'), picked.map(([p, b]) => h('label', { class: 'tick' }, b, p.name))),
    t && !t.mine && h('p', { class: 'meta' }, `From ${t.owner}. Changes show on everyone’s calendar. Your tick and reminder are your own.`),
    plan && h('div', { class: 'row' },
      h('button', { type: 'button', onclick: close }, 'Cancel'),
      h('a', { class: 'button', href: google(plan, date), target: '_blank', rel: 'noopener noreferrer' }, 'Add to Google Calendar'),
      plan.repeat && h('button', { type: 'button', onclick: () => { if (t) return shareIt(plan, { ...plan, skip: [...(plan.skip || []), date] }, null, null); ui.edit = null; set(plan.id, { skip: [...(plan.skip || []), date] }); } }, 'Skip this day'),
      t ? (ui.planend === plan.id ? [h('p', {}, t.mine ? 'Delete it from everyone’s calendar? This can’t be undone.' : 'Take it off your calendar?'), h('button', { type: 'button', class: 'danger', disabled: !!ui.sharing, onclick: () => busy(async () => { if (await s.ask('leave', { thing: t.id }) !== undefined) { ui.edit = null; ui.planend = ''; } }) }, t.mine ? 'Delete it' : 'Take it off'), h('button', { type: 'button', onclick: () => { ui.planend = ''; requestRender(); } }, 'Keep it')] : h('button', { type: 'button', class: 'danger', onclick: () => { ui.planend = plan.id; requestRender(); } }, t.mine ? 'Delete' : 'Take off my calendar'))
      : h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; remove([plan.id], plan.repeat ? 'Deleted every repeat of this plan' : 'Plan deleted'); } }, plan.repeat ? 'Delete all repeats' : 'Delete')));
}

register({
  id: 'plans', name: 'Plans', about: 'What’s on, when, and how often it comes round again.',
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
            h('span', { class: 'meta' }, [p.time, p.shared && (p.shared.mine ? (p.shared.with.length ? `With ${p.shared.with.join(', ')}` : 'Only you, for now') : `From ${p.shared.owner}`), p.repeat && REPEATS[p.repeat], goal && 'Goal: ' + goal.title].filter(Boolean).join(' · '))));
      })),
      form(date)];
  },
});
