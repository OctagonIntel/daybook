// Long-term goals: a finish date, dated steps along the way, and Bao walking the line between them.
import { all, get, set, put, newId, remove, settle, h, ui, today, addDays, addMonths, monthStart, daysBetween, fmt, can, act, toast, requestRender } from '../core.js';
import { bao, baoName, earned, rewardSince } from './bao.js';

export const AREAS = { travel: 'Travel', move: 'Moving', education: 'Education', career: 'Career', money: 'Money', health: 'Health', creative: 'Creative', other: 'Something else' };
const IDEAS = {
  move: ['Move to Hong Kong', ['Check visa options', 'Set a savings amount', 'Line up work or study', 'Gather documents', 'Find a place to stay', 'Book the flight', 'Pack and say goodbyes']],
  education: ['Finish a course', ['Choose the course', 'Enrol', 'Finish the first part', 'Halfway point', 'Final assignment', 'Exam or hand-in']],
  travel: ['Take a big trip', ['Pick the dates', 'Set the budget', 'Book flights', 'Book places to stay', 'Plan the must-sees', 'Pack']],
};
const day = (d, year) => fmt(d, { day: 'numeric', month: 'short', ...(year || d.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const away = d => { const n = daysBetween(today(), d), a = Math.abs(n), far = a < 14 ? count(a, 'day') : a < 70 ? count(Math.round(a / 7), 'week') : a < 700 ? count(Math.round(a / 30.4), 'month') : `${(a / 365.25).toFixed(1)} years`; return n === 0 ? 'today' : n > 0 ? `in ${far}` : `${far} ago`; };

export const journeys = () => all('journey').sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || a.due.localeCompare(b.due));
export const stepsOf = g => all('step').filter(s => s.goal === g.id).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || a.title.localeCompare(b.title));
const liveSteps = () => { const ok = new Set(all('journey').map(g => g.id)); return all('step').filter(s => ok.has(s.goal)); };
const saved = g => all('saved').filter(s => s.goal === g.id).reduce((t, s) => t + s.n, 0);

export function status(g) {
  const steps = stepsOf(g), done = steps.filter(s => s.done), late = steps.filter(s => !s.done && s.date && s.date < today()), next = steps.find(s => !s.done), now = today();
  const ahead = done.filter(s => s.date && s.date > now).length;
  let at = now; // where Bao stands: today, further if you're ahead, or back at the last step before the one that's late
  if (g.done) at = g.due; else if (late.length) at = done.filter(s => s.date && s.date < late[0].date).at(-1)?.date || g.start; else if (ahead && next?.date !== undefined) at = done.filter(s => s.date).at(-1).date > now ? done.filter(s => s.date).at(-1).date : now;
  const state = g.done ? 'done' : late.length || g.due < now ? 'late' : ahead ? 'ahead' : 'ok';
  return { steps, done, late, next, at, state, word: { done: 'Done', late: g.due < now && !late.length ? 'Past its date' : `${count(late.length, 'step')} overdue`, ahead: 'Ahead of plan', ok: 'On track' }[state] };
}

// ---------- pictures ----------
function path(g, s) {
  const from = [g.start, ...s.steps.map(x => x.date).filter(Boolean)].sort()[0], to = [g.due, ...s.steps.map(x => x.date).filter(Boolean)].sort().at(-1), total = Math.max(1, daysBetween(from, to));
  const x = d => Math.min(100, Math.max(0, (daysBetween(from, d) / total) * 100)) + '%';
  const mood = { done: 'party', late: 'wait', ahead: 'party', ok: 'happy' }[s.state];
  return h('div', { class: 'path', role: 'img', 'aria-label': `${g.title}: ${s.done.length} of ${s.steps.length} steps done, ${s.word.toLowerCase()}` },
    h('div', { class: 'walker', vars: { x: x(s.at) } }, can('bao.on') && bao(mood, null, baoName())),
    h('div', { class: 'track-line' }, h('i', { class: 'walked', vars: { x: x(s.at) } }),
      s.steps.filter(t => t.date).map(t => h('i', { class: 'stop' + (t.done ? ' did' : t.date < today() ? ' late' : ''), vars: { x: x(t.date) }, title: `${t.title}, ${day(t.date)}` })),
      today() >= from && today() <= to && h('i', { class: 'nowline', vars: { x: x(today()) } })),
    h('div', { class: 'ends' }, h('span', {}, day(from)), h('span', {}, day(to))));
}
// Every goal on one scale.
function overview(list) {
  const open = list.filter(g => !g.done);
  if (open.length < 2) return null;
  const from = monthStart([today(), ...open.map(g => g.start)].sort()[0]), to = addMonths([...open.map(g => g.due), today()].sort().at(-1), 1), total = daysBetween(from, to), x = d => Math.min(100, Math.max(0, (daysBetween(from, d) / total) * 100)) + '%';
  const months = Math.round(total / 30.4), step = [1, 2, 3, 6, 12, 24, 60].find(n => months / n <= 5) || 120, ticks = [];
  for (let d = from; d < to; d = addMonths(d, step)) ticks.push(d);
  return h('section', { class: 'block' }, h('h3', {}, 'The big picture'),
    h('div', { class: 'lanes' }, h('div', { class: 'lanegrid', 'aria-hidden': 'true' }, ticks.map(d => h('span', { vars: { x: x(d) } }, step >= 12 ? d.slice(0, 4) : fmt(d, { month: 'short', ...(d.slice(5, 7) === '01' || d === from ? { year: '2-digit' } : {}) }))), h('i', { class: 'nowline', vars: { x: x(today()) } })),
      open.map(g => { const s = status(g); return h('button', { class: 'lane', onclick: () => { ui.open[g.id] = true; requestRender(); setTimeout(() => document.getElementById(g.id)?.scrollIntoView({ block: 'start' }), 50); } },
        h('span', { class: 'lanename' }, g.title, h('span', { class: 'meta' }, ` ${away(g.due)}`)),
        h('span', { class: 'lanebar', 'aria-hidden': 'true' }, h('i', { class: 'span', vars: { x: x(g.start), w: `calc(${x(g.due)} - ${x(g.start)})` } }), s.steps.filter(t => t.date).map(t => h('i', { class: 'stop' + (t.done ? ' did' : t.date < today() ? ' late' : ''), vars: { x: x(t.date) } })))); })));
}

// ---------- steps ----------
function tick(s, on) {
  const g = get(s.goal), before = earned();
  set(s.id, { done: on ? today() : '' });
  if (!on) return;
  if (s.date && s.date >= today()) rewardSince(before, 'On time!', `“${s.title}” is done. ${baoName()} is doing a small dance.`);
  else toast(`“${s.title}” done. ${g ? `${g.title} moves on.` : ''}`);
}
const box = s => { const b = h('input', { type: 'checkbox', k: 'step' + s.id, 'aria-label': `Done: ${s.title}`, onchange: e => tick(s, e.target.checked) }); b.checked = !!s.done; return b; };
function stepRow(s, where) {
  if (ui.edit === s.id) {
    const title = h('input', { k: s.id + 't', required: true, maxlength: 200, 'aria-label': 'Step', value: s.title }), date = h('input', { k: s.id + 'd', type: 'date', 'aria-label': 'By', value: s.date });
    return h('li', { class: 'editing' }, h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); settle(title, date); ui.edit = null; set(s.id, { title: title.value.trim() || s.title, date: date.value }); } }, title,
      h('div', { class: 'row' }, date, h('button', { class: 'primary' }, 'Save'), h('button', { type: 'button', onclick: () => { ui.edit = null; requestRender(); } }, 'Cancel'), h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; remove([s.id], 'Step deleted'); } }, 'Delete'))));
  }
  const late = !s.done && s.date && s.date < today();
  return h('li', { class: s.done ? 'done' : '' }, box(s),
    h('button', { class: 'itemtext', k: where + s.id, 'aria-label': `Edit ${s.title}`, onclick: () => { ui.edit = s.id; requestRender(); } }, h('span', { class: 'title' }, s.title),
      h('span', { class: 'meta' + (late ? ' late' : '') }, [where === 'day' && get(s.goal)?.title, s.done ? `Done ${day(s.done)}${s.date ? (s.done <= s.date ? ', on time' : '') : ''}` : s.date ? `${late ? 'Was due' : 'By'} ${day(s.date)}, ${away(s.date)}` : 'No date'].filter(Boolean).join(' · '))),
    !s.done && can('plans.add') && where !== 'day' && h('button', { class: 'quiet', 'aria-label': `Plan time for ${s.title}`, onclick: () => { act('plans.add', { title: s.title, date: today() }); toast('Added to today’s plans'); } }, 'Plan today'));
}
function addStep(g) {
  const title = h('input', { k: g.id + 'new', required: true, maxlength: 200, 'aria-label': 'New step', placeholder: 'Add a step' }), date = h('input', { k: g.id + 'newd', type: 'date', 'aria-label': 'Do it by', max: g.due });
  return h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); if (!title.value.trim()) return; const t = title.value.trim(), d = date.value; title.value = ''; date.value = ''; settle(title, date); set(newId('step'), { type: 'step', goal: g.id, title: t, date: d, done: '' }); } }, title, date, h('button', {}, 'Add'));
}
function money(g) {
  if (!g.amount) return null;
  const n = saved(g), add = h('input', { k: g.id + 'save', type: 'number', step: 'any', 'aria-label': `Add ${g.unit || 'amount'}`, placeholder: `Add ${g.unit || ''}` });
  return h('div', { class: 'saving' }, h('div', { class: 'meterrow' }, h('div', { class: 'meter' + (n >= g.amount ? ' full' : ''), vars: { pct: Math.min(100, Math.max(0, (n / g.amount) * 100)) + '%' } }), h('span', { class: 'count' }, `${n.toLocaleString()} of ${Number(g.amount).toLocaleString()} ${g.unit || ''}`)),
    h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); const v = Number(add.value); if (!v) return; add.value = ''; settle(add); const id = newId('saved'); set(id, { type: 'saved', goal: g.id, date: today(), n: v }); toast(`${v.toLocaleString()} ${g.unit || ''} added`, () => set(id, { deleted: true })); } }, add, h('button', {}, 'Add')));
}

// ---------- a goal ----------
function card(g) {
  if (ui.edit === g.id) return h('article', { class: 'journey', id: g.id }, form(g));
  const s = status(g), open = ui.open[g.id] ?? false, left = s.steps.filter(x => !x.done), shown = open ? s.steps : left.slice(0, 1);
  return h('article', { class: 'journey', id: g.id },
    h('header', {}, h('div', {}, h('p', { class: 'meta' }, AREAS[g.area] || AREAS.other), h('h3', {}, g.title)), h('div', { class: 'when' }, h('strong', {}, g.done ? 'Done' : away(g.due)), h('span', { class: 'meta' + (s.state === 'late' ? ' late' : '') }, s.word))),
    g.why && open && h('p', { class: 'why' }, g.why),
    path(g, s), money(g),
    shown.length > 0 && h('ul', { class: 'list' }, shown.map(x => stepRow(x, 'goal'))),
    open && !g.done && addStep(g),
    h('div', { class: 'row' }, h('button', { class: 'quiet', k: 'open' + g.id, 'aria-expanded': String(open), onclick: () => { ui.open[g.id] = !open; requestRender(); } }, open ? 'Show less' : s.steps.length ? `All ${s.steps.length} steps (${s.done.length} done)` : 'Add steps'),
      open && h('button', { class: 'quiet', onclick: () => { ui.edit = g.id; requestRender(); } }, 'Edit goal'),
      (open || !left.length) && h('button', { class: !left.length && !g.done ? 'primary' : 'quiet', onclick: () => { const on = !g.done; set(g.id, { done: on ? today() : '' }); if (on) rewardSince(earned(), `${g.title}: you did it!`, `${baoName()} is crying happy soup.`); } }, g.done ? 'Reopen' : 'I did it')));
}
function form(g) {
  const k = g?.id || 'newjourney', idea = !g && ui.idea && IDEAS[ui.idea];
  const title = h('input', { k: k + 't' + (ui.idea || ''), required: true, maxlength: 120, placeholder: 'e.g. Move to Hong Kong', value: g?.title || idea?.[0] || '' });
  const area = h('select', { k: k + 'a' + (ui.idea || ''), value: g?.area || ui.idea || 'other' }, Object.entries(AREAS).map(([v, l]) => h('option', { value: v }, l)));
  const due = h('input', { k: k + 'd', type: 'date', required: true, value: g?.due || '' });
  const why = h('input', { k: k + 'w', maxlength: 300, placeholder: 'Optional', value: g?.why || '' });
  const amount = h('input', { k: k + 'n', type: 'number', min: 0, step: 'any', placeholder: 'e.g. 50000', value: g?.amount || '' }), unit = h('input', { k: k + 'u', maxlength: 12, placeholder: 'e.g. HKD', value: g?.unit || '' });
  const close = () => { ui.edit = null; ui.idea = null; ui.adding = false; requestRender(); };
  return h('form', {
    class: 'goalform', onsubmit: e => {
      e.preventDefault();
      const id = g?.id || newId('journey'), start = g?.start || today(), ops = [{ id, patch: { type: 'journey', title: title.value.trim(), area: area.value, due: due.value, why: why.value.trim(), amount: Number(amount.value) || 0, unit: unit.value.trim(), start, ...(g ? {} : { done: '' }) } }];
      if (!title.value.trim()) return;
      // Spread suggested steps evenly up to the finish date, as a first draft to adjust.
      if (idea) idea[1].forEach((t, i) => ops.push({ id: newId('step'), patch: { type: 'step', goal: id, title: t, done: '', date: addDays(start, Math.round((Math.max(0, daysBetween(start, due.value)) * (i + 1)) / idea[1].length)) } }));
      settle(title, area, due, why, amount, unit);
      if (!g) [title, due, why, amount, unit].forEach(el => { el.value = ''; settle(el); });
      ui.open[id] = true;
      put(...ops);
      close();
    },
  }, h('label', { class: 'full' }, 'What do you want to do?', title), h('label', {}, 'Kind', area), h('label', {}, 'Finish by', due), h('label', { class: 'full' }, 'Why it matters to you', why),
  h('label', {}, 'Amount to reach (optional)', amount), h('label', {}, 'Counted in', unit),
  idea && h('p', { class: 'meta full' }, `Comes with ${idea[1].length} starter steps spread up to your date. Change any of them afterwards.`),
  h('div', { class: 'row full' }, h('button', { class: 'primary' }, g ? 'Save goal' : 'Add goal'), (g || all('journey').length > 0) && h('button', { type: 'button', onclick: close }, 'Cancel'), g && h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; remove([g.id, ...stepsOf(g).map(s => s.id)], 'Goal deleted'); } }, 'Delete')));
}
export function journeyPage() {
  const list = journeys(), open = list.filter(g => !g.done), done = list.filter(g => g.done);
  return [
    (ui.adding || !list.length) && h('section', { class: 'block first' }, !list.length && h('p', { class: 'lead' }, 'Somewhere to be, something to learn, a place to live. Pick a start or write your own.'),
      h('div', { class: 'chips' }, Object.entries(IDEAS).map(([id, [name]]) => h('button', { type: 'button', 'aria-pressed': String(ui.idea === id), onclick: () => { ui.idea = ui.idea === id ? null : id; requestRender(); } }, name))), form()),
    overview(list), open.map(card),
    done.length > 0 && h('details', { open: ui.open.donegoals, ontoggle: e => { ui.open.donegoals = e.target.open; } }, h('summary', {}, `Achieved (${done.length})`), done.map(card)),
  ];
}
// ---------- for the calendar, Insights and Bao ----------
export const dueOn = date => liveSteps().filter(s => s.date === date);
export const finishOn = date => journeys().filter(g => g.due === date);
export const steps = liveSteps;
export const dayList = date => [finishOn(date).map(g => h('p', { class: 'finish' }, `${g.title} ${g.done ? 'was the plan for today. You did it.' : 'is due today.'}`)), dueOn(date).length > 0 && h('ul', { class: 'list' }, dueOn(date).map(s => stepRow(s, 'day')))];
