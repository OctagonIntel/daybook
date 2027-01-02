// Long-term goals: where you want to be, the steps to get there, and Bao walking the line between them.
// Dates can be exact, just a month (loose: true, stored as its last day), or missing.
import { all, get, set, put, newId, remove, settle, h, ui, today, addDays, addMonths, monthStart, monthEnd, weekStart, daysBetween, fmt, can, act, toast, requestRender } from '../core.js';
import { bao, baoName, baoSays, earned, rewardSince } from './bao.js';
import { length } from './study-clock.js';
import { topicOfGoal, topicPicker } from '../topics.js';

export const AREAS = { travel: 'Travel', move: 'Moving', education: 'Education', career: 'Career', money: 'Money', health: 'Health', creative: 'Creative', other: 'Something else' };
// Starting points. Each step is [stage, step].
const KINDS = {
  cert: { area: 'education', name: 'Get certified', ask: 'Which certificate?', eg: 'e.g. First aid', steps: [['Set up', 'Read what the exam covers'], ['Set up', 'Register and book the exam'], ['Study', 'Study the first half'], ['Study', 'Study the second half'], ['Exam', 'Do a full practice exam'], ['Exam', 'Sit the exam']] },
  move: { area: 'move', name: 'Move somewhere', ask: 'Where are you moving to?', eg: 'e.g. Move to Lisbon', steps: [['Get ready', 'Check which visa fits'], ['Get ready', 'Gather documents'], ['Find work', 'Apply for jobs'], ['Find work', 'Accept an offer'], ['Paperwork', 'Apply for the visa'], ['Go', 'Book flights and a first place to stay'], ['Go', 'Pack and say goodbyes']] },
  course: { area: 'education', name: 'Learn something', ask: 'What do you want to learn?', eg: 'e.g. Italian', steps: [['Start', 'Choose how to learn it'], ['Start', 'First lesson'], ['Keep going', 'Finish the first part'], ['Keep going', 'Halfway point'], ['Finish', 'Use it for real']] },
  travel: { area: 'travel', name: 'Take a trip', ask: 'Where to?', eg: 'e.g. Japan in spring', steps: [['Plan', 'Pick the dates'], ['Book', 'Book flights'], ['Book', 'Book places to stay'], ['Go', 'Pack']] },
  creative: { area: 'creative', name: 'Make something', ask: 'What are you making?', eg: 'e.g. A short film', steps: [['Start', 'Sketch the idea'], ['Make', 'Finish a rough version'], ['Make', 'Show it to someone'], ['Finish', 'Finish it properly']] },
  other: { area: 'other', name: 'Something else', ask: 'What do you want to do?', eg: 'Say it in your own words', steps: [] },
};
const day = (d, year) => fmt(d, { day: 'numeric', month: 'short', ...(year || d.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const say = (d, loose) => (!d ? 'No date yet' : loose ? fmt(d, { month: 'long', year: 'numeric' }) : day(d));
export const away = d => { if (!d) return 'no date yet'; const n = daysBetween(today(), d), a = Math.abs(n), far = a < 14 ? count(a, 'day') : a < 70 ? count(Math.round(a / 7), 'week') : a < 700 ? count(Math.round(a / 30.4), 'month') : `${(a / 365.25).toFixed(1)} years`; return n === 0 ? 'today' : n > 0 ? `in ${far}` : `${far} ago`; };

export const journeys = () => all('journey').sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.due || '9').localeCompare(b.due || '9') || a.title.localeCompare(b.title));
export const stepsOf = g => all('step').filter(s => s.goal === g.id).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.o || 0) - (b.o || 0) || a.title.localeCompare(b.title));
const liveSteps = () => { const ok = new Set(all('journey').map(g => g.id)); return all('step').filter(s => ok.has(s.goal)); };
const saved = g => all('saved').filter(s => s.goal === g.id).reduce((t, s) => t + s.n, 0);

export function status(g) {
  const steps = stepsOf(g), done = steps.filter(s => s.done), late = steps.filter(s => !s.done && s.date && s.date < today()), next = steps.find(s => !s.done), now = today();
  const ahead = done.filter(s => s.date && s.date > now).length;
  let at = now; // where Bao stands: today, further if you're ahead, or back at the last step before the one that's late
  if (g.done) at = g.due; else if (late.length) at = done.filter(s => s.date && s.date < late[0].date).at(-1)?.date || g.start; else if (ahead && next?.date !== undefined) at = done.filter(s => s.date).at(-1).date > now ? done.filter(s => s.date).at(-1).date : now;
  const state = g.done ? 'done' : late.length || (g.due && g.due < now) ? 'late' : ahead ? 'ahead' : 'ok';
  return { steps, done, late, next, at, state, word: { done: 'Done', late: g.due && g.due < now && !late.length ? 'Past its date' : `${count(late.length, 'step')} overdue`, ahead: 'Ahead of plan', ok: g.due ? 'On track' : 'No date yet' }[state] };
}

// ---------- pictures ----------
function path(g, s, lead) {
  const near = g.due && s.next && daysBetween(today(), g.due) <= 3, mood = { done: 'proud', late: 'wait', ahead: 'proud', ok: near ? 'scared' : 'happy' }[s.state], dates = s.steps.map(x => x.date).filter(Boolean);
  const from = [g.start, ...dates].sort()[0], to = [g.due, ...dates].sort().at(-1) || from, total = Math.max(1, daysBetween(from, to)), pct = n => Math.min(100, Math.max(0, n * 100)) + '%';
  // Without a finish date the line counts steps instead of days.
  const x = g.due ? t => pct(daysBetween(from, t.date) / total) : t => pct((s.steps.indexOf(t) + 1) / s.steps.length), at = g.due ? pct(daysBetween(from, s.at) / total) : pct(s.done.length / (s.steps.length || 1));
  return h('div', { class: 'path' + (lead ? '' : ' plain'), role: 'img', 'aria-label': `${g.title}: ${s.done.length} of ${s.steps.length} steps done, ${s.word.toLowerCase()}` },
    lead && can('bao.on') && h('div', { class: 'walker', vars: { x: at } }, bao(mood, null, baoName())),
    h('div', { class: 'track-line' }, h('i', { class: 'walked', vars: { x: at } }),
      s.steps.filter(t => t.date || !g.due).map(t => h('i', { class: 'stop' + (t.done ? ' did' : t.date && t.date < today() ? ' late' : ''), vars: { x: x(t) }, title: `${t.title}, ${say(t.date, t.loose)}` }))),
    h('div', { class: 'ends' }, h('span', {}, g.due ? day(from) : 'Start'), h('span', {}, g.due ? say(to, to === g.due && g.loose) : 'Done')));
}
// Every goal on one scale.
function overview(list) {
  const open = list.filter(g => !g.done && g.due);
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
export const tickStep = id => tick(get(id), true);
const box = s => { const b = h('input', { type: 'checkbox', k: 'step' + s.id, 'aria-label': `Done: ${s.title}`, onchange: e => tick(s, e.target.checked) }); b.checked = !!s.done; return b; };
// ---------- choosing a date ----------
// Chips for a rough answer, a month when you know it, an exact day when it matters.
function whenPicker(key, now, quick) {
  const w = (ui.when ||= {})[key] ||= { date: now?.date || '', loose: !!now?.loose, exact: !!now?.date && !now.loose };
  const pick = (date, loose) => { Object.assign(w, { date, loose, exact: !!date && !loose }); requestRender(); };
  const year = Number(today().slice(0, 4)), month = h('select', { 'aria-label': 'Month', value: w.date ? w.date.slice(5, 7) : '', onchange: () => both() }, h('option', { value: '' }, 'Month'), Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => h('option', { value: m }, fmt(`2024-${m}-01`, { month: 'long' }))));
  const years = h('select', { 'aria-label': 'Year', value: w.date ? w.date.slice(0, 4) : '', onchange: () => both() }, h('option', { value: '' }, 'Year'), [...new Set([...(w.date ? [w.date.slice(0, 4)] : []), ...Array.from({ length: 12 }, (_, i) => String(year + i))])].sort().map(y => h('option', { value: y }, y)));
  const both = () => { const m = month.value || (years.value ? '12' : ''); if (!m) return pick('', false); pick(monthEnd(`${years.value || (m < today().slice(5, 7) ? year + 1 : year)}-${m}-01`), true); };
  return h('div', { class: 'whenpick' },
    h('div', { class: 'chips' }, h('button', { type: 'button', 'aria-pressed': String(!w.date), onclick: () => pick('', false) }, 'No date yet'), quick.map(([l, d, loose]) => h('button', { type: 'button', 'aria-pressed': String(w.date === d && w.loose === loose), onclick: () => pick(d, loose) }, l))),
    h('div', { class: 'row' }, month, years, h('button', { type: 'button', class: 'quiet', 'aria-pressed': String(w.exact), onclick: () => { w.exact = !w.exact; if (!w.exact && w.date) { w.date = monthEnd(w.date); w.loose = true; } requestRender(); } }, w.exact ? 'Just the month' : 'Exact day'),
      w.exact && h('input', { type: 'date', 'aria-label': 'Exact day', value: w.date, onchange: e => { w.date = e.target.value; w.loose = false; requestRender(); } })));
}
const picked = key => { const w = ui.when?.[key] || {}; return { date: w.date || '', loose: !!w.loose }; };
const forget = key => { if (ui.when) delete ui.when[key]; };
const months = n => monthEnd(addMonths(today(), n));
const GOAL_QUICK = () => [['In 3 months', months(3), true], ['In 6 months', months(6), true], ['In a year', months(12), true], ['In 2 years', months(24), true]];
const STEP_QUICK = () => [['This week', addDays(weekStart(today()), 6), false], ['This month', months(0), true], ['Next month', months(1), true], ['In 3 months', months(3), true]];

// Shares unfinished steps out evenly between now and the finish date.
function spread(list, start, due) {
  const total = Math.max(0, daysBetween(start, due));
  return list.map((s, i) => { const d = addDays(start, Math.round((total * (i + 1)) / list.length)), loose = total > 120; return { id: s.id, patch: { o: i + 1, date: loose ? [monthEnd(d), due].sort()[0] : d, loose } }; });
}
// Applies changes with one message that can take them all back.
function change(ops, message) {
  const old = ops.map(({ id, patch }) => ({ id, patch: Object.fromEntries(Object.keys(patch).map(k => [k, get(id)?.[k] ?? (k === 'loose' ? false : k === 'o' ? 0 : '')])) }));
  put(...ops);
  toast(message, () => put(...old));
}
function shift(s, by) {
  const list = stepsOf(get(s.goal)).filter(x => !x.done), i = list.findIndex(x => x.id === s.id), to = list[i + by];
  if (!to) return;
  const slots = list.map(x => ({ date: x.date || '', loose: !!x.loose }));
  [list[i], list[i + by]] = [list[i + by], list[i]];
  put(...list.map((x, n) => ({ id: x.id, patch: { ...slots[n], o: n + 1 } })));
}

function makeTime(s) {
  const add = d => { act('plans.add', { title: s.title, date: d }); ui.time = null; toast(`Planned for ${d === today() ? 'today' : fmt(d, { weekday: 'long', day: 'numeric', month: 'short' })}`); requestRender(); };
  const sat = addDays(weekStart(today()), 5 + (fmt(weekStart(today()), { weekday: 'short' }) === fmt('2024-01-07', { weekday: 'short' }) ? 1 : 0));
  return h('div', { class: 'chips maketime' }, h('button', { onclick: () => add(today()) }, 'Today'), h('button', { onclick: () => add(addDays(today(), 1)) }, 'Tomorrow'), sat > addDays(today(), 1) && h('button', { onclick: () => add(sat) }, 'Saturday'), h('input', { type: 'date', min: today(), 'aria-label': 'Another day', onchange: e => e.target.value && add(e.target.value) }));
}
function stepRow(s, where, next) {
  if (ui.edit === s.id) {
    const title = h('input', { k: s.id + 't', required: true, maxlength: 200, 'aria-label': 'Step', value: s.title }), stage = h('input', { k: s.id + 's', maxlength: 40, placeholder: 'e.g. Get ready', value: s.stage || '', list: 'stages' });
    const close = () => { ui.edit = null; forget(s.id); requestRender(); };
    return h('li', { class: 'editing' }, h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); const w = picked(s.id); settle(title, stage); ui.edit = null; forget(s.id); set(s.id, { title: title.value.trim() || s.title, stage: stage.value.trim(), ...w }); } },
      title, whenPicker(s.id, s, STEP_QUICK()), h('label', {}, 'Stage (optional)', stage), h('datalist', { id: 'stages' }, [...new Set(stepsOf(get(s.goal) || {}).map(x => x.stage).filter(Boolean))].map(v => h('option', { value: v }))),
      h('div', { class: 'row' }, h('button', { class: 'primary' }, 'Save'), h('button', { type: 'button', onclick: close }, 'Cancel'), !s.done && where !== 'day' && [h('button', { type: 'button', onclick: () => shift(s, -1) }, 'Move up'), h('button', { type: 'button', onclick: () => shift(s, 1) }, 'Move down')], h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; forget(s.id); remove([s.id], 'Step deleted'); } }, 'Delete'))));
  }
  const late = !s.done && s.date && s.date < today();
  const info = [where === 'day' && get(s.goal)?.title, s.done ? `Done ${day(s.done)}${s.date && s.done <= s.date ? ', on time' : ''}` : late ? `Was due ${say(s.date, s.loose)}` : s.date ? (s.loose ? say(s.date, true) : `By ${day(s.date)}, ${away(s.date)}`) : 'No date yet'].filter(Boolean).join(' · ');
  return [h('li', { class: (s.done ? 'done' : '') + (next ? ' next' : '') }, box(s),
    h('button', { class: 'itemtext', k: where + s.id, 'aria-label': `Edit ${s.title}`, onclick: () => { ui.edit = s.id; requestRender(); } }, h('span', { class: 'title' }, s.title), h('span', { class: 'meta' + (late ? ' late' : '') }, info)),
    next && can('plans.add') && h('button', { class: 'soft-btn', 'aria-expanded': String(ui.time === s.id), onclick: () => { ui.time = ui.time === s.id ? null : s.id; requestRender(); } }, 'Make time')),
  next && ui.time === s.id && h('li', { class: 'under' }, makeTime(s))];
}
// The whole way, stage by stage.
function trail(g, s) {
  let stage;
  return h('ol', { class: 'trail' }, s.steps.flatMap(x => { const head = (x.stage || '') !== (stage || '') && x.stage; stage = x.stage || stage; const mates = s.steps.filter(y => y.stage === x.stage); return [head && h('li', { class: 'stage' }, h('h4', {}, x.stage), h('span', { class: 'meta' }, `${mates.filter(y => y.done).length} of ${mates.length}`)), stepRow(x, 'goal', x === s.next)]; }));
}
function addStep(g) {
  const title = h('input', { k: g.id + 'new', required: true, maxlength: 200, 'aria-label': 'New step', placeholder: 'Add a step, then press Enter' });
  return h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); const t = title.value.trim(); if (!t) return; title.value = ''; settle(title); title.focus(); set(newId('step'), { type: 'step', goal: g.id, title: t, date: '', loose: false, done: '', stage: '', o: (Math.max(0, ...stepsOf(g).map(x => x.o || 0))) + 1 }); } }, title, h('button', {}, 'Add'));
}
// Money stays a rough feeling, only on goals that ask for it. Older goals kept an amount, so start from how far that got.
const COVER = ['Not yet', 'A little', 'About half', 'Nearly', 'Covered'];
function money(g, open) {
  if (!(g.cost ?? g.amount > 0) || !open) return null;
  const at = g.cover ?? Math.min(4, Math.floor((saved(g) / (g.amount || 1)) * 4));
  return h('label', { class: 'cover meta' }, 'Money side', h('select', { k: g.id + 'cover', value: String(at), onchange: e => set(g.id, { cost: true, cover: Number(e.target.value) }) }, COVER.map((l, i) => h('option', { value: String(i) }, l))));
}

// ---------- a goal ----------
function card(g, i) {
  if (ui.edit === g.id) return h('article', { class: 'journey', id: g.id }, form(g));
  const s = status(g), open = ui.open[g.id] ?? false, left = s.steps.filter(x => !x.done), flip = () => { ui.open[g.id] = !open; ui.time = null; requestRender(); };
  return h('article', { class: 'journey' + (g.due || open ? '' : ' later'), id: g.id },
    h('header', {}, h('button', { class: 'goalname', k: 'open' + g.id, 'aria-expanded': String(open), onclick: flip }, h('span', { class: 'meta' }, topicOfGoal(g) && h('i', { class: `topicdot tint-${topicOfGoal(g).tint}`, 'aria-hidden': 'true' }), AREAS[g.area] || AREAS.other), h('strong', {}, g.title)),
      h('div', { class: 'when' }, g.due && h('strong', {}, g.done ? 'Done' : g.loose && daysBetween(today(), g.due) > 60 ? say(g.due, true) : away(g.due)), h('span', { class: 'pill ' + s.state }, s.word))),
    g.why && open && h('p', { class: 'why' }, g.why), can('study.for') && act('study.for', g.id) > 0 && h('p', { class: 'meta' }, `${length(act('study.for', g.id))} studied`),
    (g.due || open) && s.steps.length > 0 && path(g, s, i === 0),
    open ? trail(g, s) : s.next && h('ul', { class: 'list' }, stepRow(s.next, 'goal', true)),
    open && !g.done && addStep(g), money(g, open),
    h('div', { class: 'row tools-row' }, h('button', { class: 'quiet', onclick: flip }, open ? 'Show less' : s.steps.length ? s.steps.length === 1 ? 'See the step' : `See all ${s.steps.length} steps` : 'Add steps'),
      h('button', { class: 'quiet', onclick: () => { ui.edit = g.id; requestRender(); } }, 'Edit'),
      !g.done && g.area === 'education' && can('study.start') && h('button', { class: 'quiet', onclick: () => act('study.start', { goal: g.id, step: s.next?.id || '' }) }, 'Study'),
      open && !g.done && g.due && left.length > 1 && h('button', { class: 'quiet', onclick: () => change(spread(left, today(), g.due > today() ? g.due : months(3)), 'Steps spaced out evenly') }, 'Space steps out'),
      open && !g.done && g.due && h('button', { class: 'quiet', onclick: () => { const later = (d, loose) => (loose || d === monthEnd(d) ? monthEnd(addMonths(d, 1)) : addDays(d, 30)); change([{ id: g.id, patch: { due: later(g.due, g.loose) } }, ...left.filter(x => x.date).map(x => ({ id: x.id, patch: { date: later(x.date, x.loose) } }))], 'Everything moved a month later'); } }, 'I need another month'),
      (open || !left.length) && h('button', { class: !left.length && !g.done ? 'primary' : 'quiet', onclick: () => { const on = !g.done; set(g.id, { done: on ? today() : '' }); if (on) rewardSince(earned(), `${g.title}: you did it!`, `${baoName()} is crying happy soup.`); } }, g.done ? 'Reopen' : 'I did it')));
}
function form(g) {
  const k = g.id, title = h('input', { k: k + 't', required: true, maxlength: 120, value: g.title });
  const area = h('select', { k: k + 'a', value: g.area || 'other' }, Object.entries(AREAS).map(([v, l]) => h('option', { value: v }, l)));
  const why = h('input', { k: k + 'w', maxlength: 300, placeholder: 'Optional', value: g.why || '' });
  const cost = h('input', { type: 'checkbox', k: k + 'n' }), bell = h('input', { type: 'checkbox', k: k + 'q' }); const early = h('select', { k: k + 'e', 'aria-label': 'When to remind me of a step', value: g.ahead || '' }, [['', 'When I chose in Settings'], ['0', 'On the day'], ['1', 'The day before'], ['3', '3 days before'], ['7', 'A week before'], ['14', '2 weeks before']].map(([v, l]) => h('option', { value: v }, l))); cost.checked = g.cost ?? g.amount > 0; bell.checked = !g.quiet;
  const usual = topicOfGoal({ area: g.area }), topic = topicPicker(k + 'p', g.topic || '', usual && `${usual.name}, like its kind`, () => {});
  const close = () => { ui.edit = null; forget(k); requestRender(); };
  return h('form', { class: 'goalform', onsubmit: e => { e.preventDefault(); if (!title.value.trim()) return; const w = picked(k); settle(title, area, why); set(g.id, { title: title.value.trim(), area: area.value, due: w.date, loose: w.loose, why: why.value.trim(), cost: cost.checked, quiet: !bell.checked, ahead: early.value, topic: topic.value }); settle(early, topic); close(); } },
    h('label', { class: 'full' }, 'Name', title), h('div', { class: 'full' }, h('span', { class: 'label' }, 'Finish by'), whenPicker(k, { date: g.due, loose: g.loose }, GOAL_QUICK())),
    h('label', { class: 'full' }, 'Why it matters to you', why), h('label', { class: 'full' }, 'Kind', area), h('label', { class: 'full' }, 'Topic, for its colour', topic), h('label', { class: 'full tick' }, cost, 'This one needs some money'), h('label', { class: 'full tick' }, bell, 'Remind me about its steps'), h('label', { class: 'full' }, 'When', early),
    h('div', { class: 'row full' }, h('button', { class: 'primary' }, 'Save'), h('button', { type: 'button', onclick: close }, 'Cancel'), h('button', { type: 'button', class: 'danger', onclick: () => { ui.edit = null; forget(k); remove([g.id, ...stepsOf(g).map(s => s.id)], 'Goal deleted'); } }, 'Delete goal')));
}

// ---------- a new goal, as a short chat ----------
function guide() {
  const q = ui.guide ||= { at: 0 }, kind = KINDS[q.kind], go = n => { q.at = n; requestRender(); setTimeout(() => document.querySelector('.ask')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30); }, w = picked('guide');
  const quit = () => { ui.guide = null; ui.adding = false; forget('guide'); requestRender(); };
  const answers = [kind?.name, q.title, say(w.date, w.loose), q.why || 'Skipped'];
  const asks = [
    () => ['What are we going for?', h('div', { class: 'chips big' }, Object.entries(KINDS).map(([id, x]) => h('button', { type: 'button', 'aria-pressed': String(q.kind === id), onclick: () => { if (q.kind !== id) { q.kind = id; q.steps = x.steps.map(([stage, title]) => ({ stage, title, on: true })); } go(q.title ? q.at + 1 : 1); } }, x.name)))],
    () => { const title = h('input', { k: 'guidet', required: true, maxlength: 120, 'aria-label': 'Goal name', placeholder: kind.eg, value: q.title || '' }); return [kind.ask, h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); if (!title.value.trim()) return; q.title = title.value.trim(); settle(title); go(2); } }, title, h('button', { class: 'primary' }, 'Next'))]; },
    () => ['When would you like to be done? A rough guess is fine.', h('div', { class: 'stack' }, whenPicker('guide', null, GOAL_QUICK()), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => go(3) }, w.date ? `Aim for ${say(w.date, w.loose)}` : 'Decide later')))],
    () => { const why = h('input', { k: 'guidew', maxlength: 300, 'aria-label': 'Why', placeholder: 'For the days it feels far away', value: q.why || '' }); return ['Why does it matter to you?', h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); q.why = why.value.trim(); settle(why); go(4); } }, why, h('button', { class: 'primary' }, 'Next'))]; },
    () => {
      const more = h('input', { k: 'guidem', maxlength: 200, 'aria-label': 'Add your own step', placeholder: 'Add your own step' }), on = q.steps.filter(x => x.on);
      return [q.steps.length ? 'Here’s a first draft of the way there. Keep what fits.' : 'What’s the first small step?', h('div', { class: 'stack' },
        q.steps.length > 0 && h('ul', { class: 'list' }, q.steps.map((x, i) => { const b = h('input', { type: 'checkbox', k: 'guides' + i, onchange: e => { x.on = e.target.checked; requestRender(); } }); b.checked = x.on; return h('li', {}, h('label', { class: 'itemtext' }, b, h('span', {}, x.title))); })),
        h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); if (!more.value.trim()) return; q.steps.push({ stage: q.steps.at(-1)?.stage || '', title: more.value.trim(), on: true }); more.value = ''; settle(more); requestRender(); } }, more, h('button', {}, 'Add')),
        h('div', { class: 'row' }, h('button', {
          class: 'primary', onclick: () => {
            const id = newId('journey'), list = on.map(x => ({ id: newId('step'), ...x })), dates = w.date > today() ? spread(list, today(), w.date) : list.map((x, i) => ({ patch: { o: i + 1, date: '', loose: false } }));
            ui.open[id] = true;
            put({ id, patch: { type: 'journey', title: q.title, area: kind.area, start: today(), due: w.date, loose: w.loose, why: q.why || '', done: '' } }, ...list.map((x, i) => ({ id: x.id, patch: { type: 'step', goal: id, title: x.title, stage: x.stage, done: '', ...dates[i].patch } })));
            quit(); setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
          },
        }, 'Start this goal'))) ];
    },
  ];
  const [ask, body] = asks[q.at]();
  return h('section', { class: 'guide block first' },
    answers.slice(0, q.at).map((a, i) => h('button', { class: 'answer', 'aria-label': `Change: ${a}`, onclick: () => go(i) }, a)),
    h('div', { class: 'ask' }, baoSays(ask, 'happy'), body), (q.at > 0 || all('journey').length > 0) && h('button', { class: 'quiet', onclick: quit }, all('journey').length ? 'Never mind' : 'Start over'));
}
export function journeyPage() {
  const list = journeys(), open = list.filter(g => !g.done), dated = open.filter(g => g.due), later = open.filter(g => !g.due), done = list.filter(g => g.done);
  return [
    (ui.adding || !list.length) && guide(),
    overview(list), dated.map(card),
    later.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Later'), later.map(g => card(g))),
    done.length > 0 && h('details', { open: ui.open.donegoals, ontoggle: e => { ui.open.donegoals = e.target.open; } }, h('summary', {}, `Achieved (${done.length})`), done.map(g => card(g))),
  ];
}
// ---------- for the calendar, Insights and Bao ----------
export const dueOn = date => liveSteps().filter(s => s.date === date);
export const finishOn = date => journeys().filter(g => g.due === date);
export const steps = liveSteps;
export const dayList = date => [finishOn(date).map(g => h('p', { class: 'finish' }, `${g.title} ${g.done ? 'was the plan for today. You did it.' : 'is due today.'}`)), dueOn(date).length > 0 && h('ul', { class: 'list' }, dueOn(date).map(s => stepRow(s, 'day')))];
