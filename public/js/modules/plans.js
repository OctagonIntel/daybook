// Plans: one-off and repeating things to do, with or without a time.
import { register, today, addDays, range, fmt, toast, all, on, get, set, put, newId, remove, settle, weekday, daysBetween, monthStart, h, ui, requestRender, act, enabled } from '../core.js';
import * as s from '../sharing.js';
import { writePlan } from '../plan-share.js';
import { tidyWhen, begins, began, next, long, canTick, without, upTo, timesLeft, moveAll, inWords, rule } from '../plan-dates.js';
import { eventSheet } from '../event-sheet.js';

// Something that takes up several days has one tick, on the day it began.
const doneId = (p, date) => `done:${p.id}:${p.from || date}`;
export const isDone = (p, date) => !!get(doneId(p, date))?.on;
// Plans others share with you, or you with them. Your own tick, bell, goal and colour stay yours, in a small record beside it.
const withShared = () => enabled().some(m => m.id === 'shared');
const shared = () => (withShared() ? s.sharedPlans().map(p => { const own = get('own:' + p.id); return own ? { ...p, quiet: own.quiet, goal: own.goal || '', tint: own.tint || '', count: !!own.count } : p; }) : []);
export const planBy = id => get(id) || shared().find(p => p.id === id);
const order = (a, b) => long(b) - long(a) || (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title);
const lasting = () => [...all('plan').filter(p => p.repeat || long(p)), ...shared()];
// What begins on a day, and what is going on that day: a trip is in both on its first day and only in the second after that.
export const plansOn = date => [...on('plan', date).filter(p => !p.repeat && !long(p)), ...lasting().filter(p => begins(p, date))].sort(order);
export const eventsOn = date => [...on('plan', date).filter(p => !p.repeat && !long(p)), ...lasting().map(p => { const from = began(p, date); return from && { ...p, from }; }).filter(Boolean)].sort(order);
const doneCount = (date, goal) => plansOn(date).filter(p => isDone(p, date) && (!goal || p.goal === goal.id)).length;
// What you're counting down to, nearest first.
export const countdowns = () => [...all('plan'), ...shared()].filter(p => p.count).map(p => ({ p, date: next(p, today()) })).filter(x => x.date).sort((a, b) => a.date.localeCompare(b.date));

// Opens Google Calendar with the event filled in, for you to save there. A one-off copy: later changes don't follow.
function google(title, w) {
  const day = d => d.replaceAll('-', ''), last = addDays(w.date, w.days - 1), [hh, mm] = (w.time || '0:0').split(':').map(Number), two = n => String(n).padStart(2, '0');
  const end = w.end ? `${day(last)}T${w.end.replace(':', '')}00` : hh === 23 ? `${day(addDays(last, 1))}T00${two(mm)}00` : `${day(last)}T${two(hh + 1)}${two(mm)}00`, recur = rule(w);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: w.time ? `${day(w.date)}T${w.time.replace(':', '')}00/${end}` : `${day(w.date)}/${day(addDays(last, 1))}`, ...(recur && { recur }) });
}
const busy = async fn => { if (ui.sharing) return; ui.sharing = true; requestRender(); try { return await fn(); } finally { ui.sharing = false; requestRender(); } };
const ticksOf = id => all('done').filter(d => d.on && d.id.startsWith(`done:${id}:`)).map(d => d.id.slice(-10));
const carry = (from, to, dates, by = 0) => dates.flatMap(d => [{ id: `done:${to}:${addDays(d, by)}`, patch: { type: 'done', on: true } }, ...(from === to && !dates.includes(addDays(d, -by)) ? [{ id: `done:${from}:${d}`, patch: { on: false } }] : [])]);

// Saves one event and gives back its id, or nothing when that didn't work. plan: the one to change, if there is one. A shared one needs a
// connection, so nobody's change gets lost; yours becomes a shared one as soon as someone is picked.
async function write(plan, { title, when, own, who }) {
  const t = plan?.shared;
  if (!t && !who.length) { const id = plan?.id || newId('plan'); set(id, { type: 'plan', title, ...when, ...own }); return id; }
  return busy(async () => {
    const id = t?.id || crypto.randomUUID(), body = writePlan(when), key = 'sh:' + id;
    if (!t || body !== writePlan(plan) || title !== plan.title) {
      const r = await s.ask('save', { thing: id, kind: 'plan', title: title.slice(0, 120), body, base: t?.rev || 0 });
      if (r === undefined) return;
      if (!r) return void toast('Someone changed this plan just now. Have another look.');
    }
    if ((!t || t.mine) && String([...who].sort()) !== String([...(t?.people || [])].sort()) && await s.ask('with', { thing: id, people: who }) === undefined) { if (!t) await s.ask('leave', { thing: id }); return; }
    put({ id: 'own:' + key, patch: { type: 'own', ...own } }, ...(!t && plan ? [{ id: plan.id, patch: { deleted: true, moved: key } }, ...carry(plan.id, key, ticksOf(plan.id))] : []));
    return key;
  });
}
const trim = async (plan, patch) => (plan.shared ? !!await write(plan, { title: plan.title, when: tidyWhen({ ...plan, ...patch }), own: { quiet: !!plan.quiet, goal: plan.goal || '', tint: plan.tint || '', count: !!plan.count }, who: plan.shared.people }) : (set(plan.id, patch), true));

// Opens the window for an event: an existing one on the day you tapped it, or a new one.
export function openPlan(plan, at, more = {}) {
  const t = plan?.shared, series = !!plan?.repeat, mine = !t || t.mine, people = withShared() && s.mine() ? s.people().filter(p => p.state === 'on') : [];
  eventSheet({
    start: plan || { date: at, days: 1, ...more }, title: plan ? plan.title : more.title, own: plan && { quiet: !!plan.quiet, goal: plan.goal || '', tint: plan.tint || '', count: !!plan.count }, who: t?.people, at, fresh: !plan, series, parts: series && mine, later: series && at > plan.date,
    goals: act('goals.list') || [], people, fixed: !mine, note: t && !t.mine && `From ${t.owner}. Changes show on everyone’s calendar. Your tick, reminder and colour are your own.`, google: v => google(v.title, v.when),
    lastWord: t && { label: t.mine ? 'Delete it for everyone' : 'Take it off my calendar', about: t.mine ? 'It disappears from everyone’s calendar. This can’t be undone.' : 'The others keep it.' },
    async save(v, scope) {
      if (!plan || !series) {
        const id = await write(plan, v); if (!id) return false;
        if (plan && id === plan.id && plan.date !== v.when.date && isDone(plan, plan.date)) put(...carry(id, id, [plan.date], daysBetween(plan.date, v.when.date)));
        show(v.when.date); toast(plan ? (t ? 'Saved for everyone' : 'Saved') : v.who.length ? 'It’s on both calendars now' : 'It’s in your calendar'); return true;
      }
      const ticks = ticksOf(plan.id);
      if (scope === 'all') {
        const when = moveAll(plan, at, v.when), by = daysBetween(plan.date, when.date), id = await write(plan, { ...v, when }); if (!id) return false;
        if (by && id === plan.id && ticks.length) put(...carry(id, id, ticks, by));
      } else {
        // The new one first: if the connection drops in between, there is one too many instead of one missing.
        const one = scope === 'one', when = one ? tidyWhen({ ...v.when, date: v.when.date, repeat: '' }) : { ...v.when, skip: (plan.skip || []).filter(d => d > at), times: v.when.times && v.when.times === plan.times ? timesLeft(plan, at) : v.when.times };
        const id = await write(null, { ...v, when }); if (!id) return false;
        const moved = ticks.filter(d => (one ? d === at : d >= at)); if (moved.length) put(...carry(plan.id, id, moved, daysBetween(at, v.when.date)));
        if (!await trim(plan, one ? without(plan, at) : upTo(plan, at))) return false;
      }
      show(v.when.date); toast('Saved'); return true;
    },
    async remove(scope) {
      if (scope === 'all') { if (!t) { remove([plan.id], series ? 'Deleted, with every repeat' : 'Deleted'); return true; } return await busy(() => s.ask('leave', { thing: t.id })) !== undefined; }
      const old = { skip: plan.skip || [], stop: plan.stop || '', times: plan.times || 0 }; if (!await trim(plan, scope === 'one' ? without(plan, at) : upTo(plan, at))) return false;
      toast(scope === 'one' ? 'Deleted that one' : 'Deleted from there on', t ? undefined : () => set(plan.id, old)); return true;
    },
  });
}
function show(date) { if (ui.view !== 'calendar') return; ui.date = date; ui.month = monthStart(date); requestRender(); }
// The quick way: a name and Enter. Everything else is in the window.
function quick(date) {
  const k = 'new' + date, title = h('input', { k: k + 't', required: true, maxlength: 120, 'aria-label': 'Add something to this day', placeholder: 'Add something', autocomplete: 'off' });
  return h('form', { class: 'row add planform', onsubmit: e => { e.preventDefault(); const v = title.value.trim(); if (!v) return; title.value = ''; settle(title); set(newId('plan'), { type: 'plan', title: v, ...tidyWhen({ date }), goal: '' }); } }, title, h('button', { class: 'primary' }, 'Add'),
    h('button', { type: 'button', k: k + 'm', 'aria-label': 'More choices: time, several days, repeat', onclick: () => { const v = title.value.trim(); title.value = ''; settle(title); openPlan(null, date, { title: v }); } }, 'More…'));
}
const clockOf = p => (p.time ? (p.end && !long(p) ? `${p.time}–${p.end}` : p.time) : '');

register({
  id: 'plans', name: 'Plans', about: 'What’s on, when, and how often it comes round again.',
  signals: [
    { id: 'plans.linked', label: 'Plans linked to this goal', goalOnly: true, count: (d, goal) => doneCount(d, goal) },
    { id: 'plans.done', label: 'Plans completed', count: d => doneCount(d) },
  ],
  actions: {
    'plans.add': ({ id, ...plan }) => set(id || newId('plan'), { type: 'plan', goal: '', deleted: false, ...plan, ...tidyWhen(plan) }),
    'plans.open': ({ id, date }) => { const p = planBy(id); if (p) openPlan(p, (p.repeat && next(p, date || p.date)) || p.date); },
  },
  report(days) {
    const per = days.filter(d => d < today()).map(d => ({ d, all: plansOn(d).filter(canTick).length, done: plansOn(d).filter(p => canTick(p) && isDone(p, d)).length })), sum = (l, k) => l.reduce((t, x) => t + x[k], 0), total = sum(per, 'all');
    if (!total) return null;
    const share = Math.round((sum(per, 'done') / total) * 100), byDay = [0, 1, 2, 3, 4, 5, 6].map(w => per.filter(x => weekday(x.d) === w)).filter(l => sum(l, 'all') >= 3).sort((a, b) => sum(b, 'done') / sum(b, 'all') - sum(a, 'done') / sum(a, 'all'));
    return { line: `You finished ${sum(per, 'done')} of ${total} plans (${share}%).`, facts: [byDay.length > 1 && `${fmt(byDay[0][0].d, { weekday: 'long' })} is your strongest day, ${fmt(byDay.at(-1)[0].d, { weekday: 'long' })} the one where plans slip.`, share < 40 && total >= 10 && 'Planning fewer things a day may make them easier to finish.'] };
  },
  insights() {
    const out = [], days = range(addDays(today(), -30), addDays(today(), -1));
    const open = days.slice(-7).flatMap(d => on('plan', d).filter(p => !p.repeat && canTick(p) && !isDone(p, d)));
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
  // Longer ones are drawn across the days instead, see ribbons() in app.js.
  marks: date => eventsOn(date).filter(p => !long(p)).map(p => ({ kind: 'plan', tint: p.tint, text: (p.time ? p.time + ' ' : '') + p.title, done: isDone(p, date) })),
  open: true,
  day(date) {
    const plans = eventsOn(date), goals = act('goals.list') || [];
    return [
      plans.length > 0 && h('ul', { class: 'list events' }, plans.map(p => {
        const done = isDone(p, date), goal = p.goal && goals.find(g => g.id === p.goal), from = p.from || date;
        const box = canTick(p) && h('input', { type: 'checkbox', k: 'tick' + p.id, 'aria-label': `Done: ${p.title}`, onchange: e => set(doneId(p, date), { type: 'done', on: e.target.checked }) });
        if (box) box.checked = done;
        return h('li', { class: [done && 'done', p.tint && `tinted tint-${p.tint}`].filter(Boolean).join(' ') }, box || h('span', { class: 'evmark', 'aria-hidden': 'true' }),
          h('button', { class: 'itemtext', k: 'edit' + p.id, title: 'Change', onclick: () => openPlan(planBy(p.id) || p, from) },
            h('span', { class: 'title' }, p.title),
            h('span', { class: 'meta' }, [long(p) && `Day ${daysBetween(from, date) + 1} of ${p.days}`, clockOf(p), p.shared && (p.shared.mine ? (p.shared.with.length ? `With ${p.shared.with.join(', ')}` : 'Only you, for now') : `From ${p.shared.owner}`), inWords(p), goal && 'Goal: ' + goal.title].filter(Boolean).join(' · '))));
      })),
      quick(date)];
  },
});
