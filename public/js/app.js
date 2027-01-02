// The shell: calendar, year heat map, day panel, settings. Modules fill in the rest.
import { h, svg, ui, mount, allModules, requestRender, enabled, moduleName, settings, today, addDays, addMonths, monthStart, monthEnd, weekStart, range, fmt, link, sync, waiting, signOut, set, get, act, can, toast, settle, daysBetween } from './core.js';
import { signIn, withCode, finish, handBack } from './cloud.js';
import { say, startReset, resetting, resetPage, takeLink, lostApp, spareForm } from './reset.js';
import { applyLooks } from './looks.js';
import { settingsPage, preview } from './settings-page.js';
import { welcoming, welcomePage } from './welcome.js';
import { ratingOf, levelName, stickerOn, quickRate } from './modules/rating.js';
import { bao, sticker } from './modules/bao.js';
import { eventsOn, isDone, planBy, openPlan, countdowns } from './modules/plans.js';
import { long } from './plan-dates.js';
import { reschedule } from './modules/plans.js';
import { weekView, weekDays, weekTitle } from './week.js';
import { lift, dragging, dayAt, arrange } from './drag.js';
import { topicOf, topicOfGoal, topicOfDay, byTopic, dayPicker, toTopics } from './topics.js';
import { blendDay } from './tints.js';
import { refreshGoogle } from './google.js';
import { dueOn, finishOn } from './modules/journeys.js';
import { updatePal } from './pal.js';
import { turnOff, snooze } from './reminders.js';
import './modules/meals.js';
import './modules/goals.js';
import './modules/food.js';
import './modules/training.js';
import './modules/study.js';
import './modules/chat.js';
import './modules/insights.js';
import './modules/room.js';
import './modules/memories.js';
import './modules/search.js';
import './modules/cycle.js';
import './modules/shared.js';
import './modules/notes.js';
import './pull.js';
// To add a module: create modules/yours.js, call register({...}) in it, and import it here.

const has = id => enabled().some(m => m.id === id);
const heat = date => (has('rating') ? ratingOf(date) : 0);
// Days can show what they were about instead of how they went.
const themed = () => byTopic() && (has('plans') || has('goals'));
const about = date => { const day = topicOfDay(date); return day ? [{ ...day, n: 1 }] : blendDay([...(has('plans') ? eventsOn(date).map(p => ({ topic: topicOf(p), tint: p.tint })) : []), ...(has('goals') ? [...dueOn(date).map(s => get(s.goal)), ...finishOn(date)].map(g => ({ topic: topicOfGoal(g) })) : [])]); };
const shown = date => (themed() ? 0 : heat(date)), slices = list => list.length > 0 && h('span', { class: 'slices', 'aria-hidden': 'true' }, list.slice(0, 4).map(t => h('i', { class: `tint-${t.tint || 'none'}` })));
const describe = (date, list) => fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (list ? list.filter(t => t.name).map(t => `, ${t.name}`).join('') : heat(date) ? `, ${levelName(heat(date))}` : '');
// What the colours mean, for the days on screen.
function legend(year) {
  const on = themed(), both = has('rating') && (has('plans') || has('goals')), a = year ? ui.month.slice(0, 4) + '-01-01' : ui.month, seen = new Map();
  if (on) for (const d of range(a, year ? a.slice(0, 4) + '-12-31' : monthEnd(a))) for (const t of about(d)) if (t.name) seen.set(t.name, t);
  return [both && h('div', { class: 'switch small', role: 'group', 'aria-label': 'What colours the days' }, [['', 'Rating'], ['topic', 'Topic']].map(([v, l]) => h('button', { k: 'daycolour' + v, 'aria-pressed': String(on === !!v), onclick: () => set('settings', { type: 'settings', daycolour: v }) }, l))),
    on ? [...[...seen.values()].map(t => h('span', { class: 'topicname' }, h('i', { class: `tint-${t.tint || 'none'}` }), t.name)), !seen.size && h('span', {}, 'Nothing with a topic yet'), h('button', { class: 'quiet', k: 'totopics', onclick: toTopics }, 'Change topics')]
      : has('rating') && h('span', { 'aria-hidden': 'true' }, levelName(1), h('span', { class: 'scalebar' }, [1, 2, 3, 4, 5].map(n => h('i', { class: `heat${n}` }))), levelName(5))];
}

function pick(date) { ui.date = date; ui.month = monthStart(date); ui.edit = null; ui.mealDate = null; requestRender(); }
// On a phone the day's list sits under the calendar: bring what's on that day into view.
const small = matchMedia('(max-width: 860px)'), peek = d => { if (small.matches && has('plans') && eventsOn(d).length) setTimeout(() => document.querySelector('.day .events')?.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }), 60); };
const grid = month => { const a = weekStart(month); return range(a, addDays(weekStart(monthEnd(month)), 6)); };
const weekdays = style => range(weekStart(today()), addDays(weekStart(today()), 6)).map(d => h('span', {}, fmt(d, { weekday: style })));

function arrows(e) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (!step) return;
  e.preventDefault();
  pick(addDays(ui.date, step));
  setTimeout(() => document.querySelector('.cell[aria-pressed=true]')?.focus(), 20);
}
const monthView = () => [h('div', { class: 'names', 'aria-hidden': 'true' }, weekdays('short')), h('div', { class: 'sheets' }, monthGrid(ui.month))];
// Events that take up several days, as ribbons across the week. Each keeps its own row for as long as it lasts that week, three at most.
function ribbons(days) {
  const out = [], lanes = [], more = {};
  for (let w = 0; w * 7 < days.length; w++) {
    const week = days.slice(w * 7, w * 7 + 7), found = new Map(), taken = [];
    week.forEach((d, i) => { for (const p of eventsOn(d)) if (long(p)) { const k = p.id + p.from, r = found.get(k) || { p, from: i, to: i, w, first: p.from === d }; r.to = i; found.set(k, r); } });
    lanes[w] = 0;
    for (const r of [...found.values()].sort((a, b) => a.from - b.from || b.to - a.to)) { let row = 0; while (taken[row] >= r.from) row++; taken[row] = r.to; if (row < 3) { out.push({ ...r, row }); lanes[w] = Math.max(lanes[w], row + 1); } else for (let i = r.from; i <= r.to; i++) more[week[i]] = (more[week[i]] || 0) + 1; }
  }
  return { list: out, lanes, more };
}
function monthGrid(month) {
  const days = grid(month), long3 = has('plans') ? ribbons(days) : { list: [], lanes: [], more: {} };
  return h('div', { class: 'month' + (long3.list.length ? ' ribboned' : ''), onkeydown: arrows }, days.map((d, i) => {
      const marks = enabled().flatMap(m => m.marks?.(d) || []), strip = enabled().map(m => m.strip?.(d)).find(Boolean), list = themed() && about(d);
      return h('button', {
        class: `cell heat${shown(d)}${list && list.length ? ' themed' : ''}` + (d.slice(0, 7) !== month.slice(0, 7) ? ' out' : '') + (d === today() ? ' now' : '') + (strip ? ` strip ${strip.kind}` : ''),
        vars: { r: Math.floor(i / 7) + 1, c: (i % 7) + 1, lanes: long3.lanes[Math.floor(i / 7)] || 0 }, k: 'c' + d, tabindex: d === ui.date || (ui.date.slice(0, 7) !== month.slice(0, 7) && d === month) ? 0 : -1,
        'aria-pressed': String(d === ui.date), 'aria-label': describe(d, list) + (marks.length ? `, ${marks.length} ${marks.length === 1 ? 'entry' : 'entries'}` : '') + long3.list.filter(r => i >= r.w * 7 + r.from && i <= r.w * 7 + r.to).map(r => `, ${r.p.title}`).join('') + (strip ? `, ${strip.say}` : ''), onclick: () => { pick(d); peek(d); },
      },
        list && slices(list), h('span', { class: 'num' }, String(Number(d.slice(8))), long3.more[d] && h('small', {}, `+${long3.more[d]}`)),
        settings().titles && h('span', { class: 'titles' }, marks.slice(0, 3).map(m => h('span', { class: m.kind + (m.done ? ' did' : '') + (m.tint ? ` tint-${m.tint}` : ''), 'data-ev': m.ev, 'data-at': d }, m.text)), marks.length > 3 && h('span', { class: 'extra' }, `+${marks.length - 3} more`)),
        !settings().nostickers && stickerOn(d) && sticker(stickerOn(d)),
        !settings().nodots && h('span', { class: 'dots' + (settings().titles ? ' alsotitles' : '') }, [...new Set(marks.map(m => (m.big ? 'finish' : m.kind)).filter(k => ['plan', 'goal', 'finish'].includes(k)))].map(k => h('i', { class: k }))));
    }), long3.list.map(r => h('span', { class: `ribbon tint-${r.p.tint || 'none'}${r.first ? ' starts' : ''}${days[r.w * 7 + r.to] === addDays(r.p.from, r.p.days - 1) ? ' ends' : ''}${isDone(r.p, r.p.from) ? ' did' : ''}`, 'aria-hidden': 'true', 'data-ev': r.p.id, 'data-at': r.p.from, vars: { r: r.w + 1, c: r.from + 1, n: r.to - r.from + 1, row: r.row }, onclick: () => { pick(days[r.w * 7 + r.from]); openPlan(planBy(r.p.id) || r.p, r.p.from); } }, r.p.title)));
}
function yearView() {
  const year = ui.month.slice(0, 4);
  const rated = range(year + '-01-01', year + '-12-31').map(heat).filter(Boolean);
  return [
    h('p', { class: 'meta' }, rated.length ? `${rated.length} ${rated.length === 1 ? 'day' : 'days'} rated, averaging ${(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1)} out of 5.` : 'No days rated this year yet.'),
    can('year.play') && h('button', { class: 'playyear', onclick: () => act('year.play', year) }, can('bao.on') && bao('party'), h('span', {}, h('strong', {}, year < today().slice(0, 4) ? `Look back at ${year}` : `${year} so far`), h('span', { class: 'meta' }, 'Your year as a little story'))),
    h('div', { class: 'year' }, Array.from({ length: 12 }, (_, i) => addMonths(year + '-01-01', i)).map(m => h('section', {},
      h('button', { class: 'quiet monthname', onclick: () => { ui.month = m; ui.mode = 'month'; requestRender(); } }, fmt(m, { month: 'long' })),
      h('div', { class: 'mini' }, grid(m).map(d => { if (d.slice(0, 7) !== m.slice(0, 7)) return h('span'); const list = themed() && about(d); return h('button', {
        class: `heat${shown(d)}` + (d === today() ? ' now' : ''), tabindex: -1, 'aria-pressed': String(d === ui.date), 'aria-label': describe(d, list), title: describe(d, list), onclick: () => pick(d),
      }, list && slices(list)); }))))),
  ];
}
// Appointments and goal dates, kept out of the grid and listed here instead.
function comingUp() {
  const n = Number(settings().ahead) || 14, rows = range(today(), addDays(today(), n - 1)).flatMap(d => [
    ...(has('goals') ? finishOn(d).filter(g => !g.done).map(g => ({ d, text: g.title, note: 'Finish date' })) : []), ...(has('goals') ? dueOn(d).filter(s => !s.done).map(s => ({ d, text: s.title, note: 'Goal step' })) : []),
    ...(has('plans') ? eventsOn(d).filter(p => !isDone(p, d) && (long(p) ? d === p.from || d === today() : !['daily', 'weekdays'].includes(p.repeat) || d <= addDays(today(), 1))).map(p => ({ d, text: p.title, note: long(p) ? (d === p.from ? `${p.days} days` : `Day ${daysBetween(p.from, d) + 1} of ${p.days}`) : p.time || '', run: () => openPlan(planBy(p.id) || p, p.from || d) })) : [])]);
  const shown = rows.slice(0, ui.open.coming ? 60 : 6), name = d => (d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }));
  return h('section', { class: 'coming' }, h('h3', {}, 'Coming up'), shown.length ? h('ul', {}, shown.map(r => h('li', {}, h('button', { onclick: () => { pick(r.d); r.run?.(); } }, h('span', { class: 'when' }, name(r.d)), h('span', { class: 'what' }, r.text), h('span', { class: 'meta' }, r.note))))) : h('p', { class: 'meta' }, `Nothing planned for the next ${n} days. Put the kettle on.`),
    rows.length > 6 && h('button', { class: 'quiet', onclick: () => { ui.open.coming = !ui.open.coming; requestRender(); } }, ui.open.coming ? 'Show fewer' : `${rows.length - 6} more`));
}
// The rating and plans stay open; everything else folds down to one line until you want it.
function section(m) {
  const body = m.day(ui.date), title = { rating: 'How was the day?' }[m.id] || moduleName(m), key = 'day' + m.id;
  if (m.open) return h('section', {}, h('h3', {}, title), body);
  return h('details', { class: 'fold', open: ui.open[key] ?? !!m.urgent?.(ui.date), ontoggle: e => { if ((ui.open[key] ?? !!m.urgent?.(ui.date)) !== e.target.open) ui.open[key] = e.target.open; } }, h('summary', {}, h('span', {}, title), h('span', { class: 'meta' }, m.brief?.(ui.date) || '')), h('div', { class: 'foldbody' }, body));
}
// Days until the things you asked to count down to.
function counting() {
  const list = has('plans') ? countdowns().slice(0, 4) : [];
  return list.length > 0 && h('section', { class: 'countdowns', 'aria-label': 'Counting down' }, list.map(({ p, date }) => { const n = daysBetween(today(), date); return h('button', { onclick: () => { pick(date); openPlan(p, date); } }, n ? h('strong', {}, String(n)) : can('bao.on') ? bao('party') : h('strong', {}, '🎉'), h('span', {}, n ? `${n === 1 ? 'day' : 'days'} until` : 'It’s today:', ' ', h('b', {}, p.title))); }));
}
// Holding a day, or dragging over several with a mouse, starts a new event for just those days.
let held = null;
const cellAt = (x, y) => document.elementsFromPoint(x, y).find(e => e.matches('.sheets .cell'))?.dataset.k.slice(1), ends = () => [held.from, held.to].sort();
const paint = (a = '', b = '') => { if (held?.on) [a, b] = ends(); for (const c of document.querySelectorAll('.sheets .cell')) { const d = c.dataset.k.slice(1); c.classList.toggle('held', !!a && d >= a && d <= b); } };
const reach = d => { if (d && d !== held.to) { held.to = d; held.on = true; paint(); } };
function letGo() { const h0 = held; if (!held) return; clearTimeout(held.timer); const [a, b] = ends(); held = null; paint(); if (h0.on) { ui.date = a; openPlan(null, a, { days: daysBetween(a, b) + 1 }); requestRender(); } }
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') letGo(); });
// Picking up an event in the month: drop it on another day, or pull the end of a ribbon to make it longer.
let taken = false;
function takeEvent(e) {
  const { clientX: x, clientY: y } = e, under = r => { const b = r.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
  const el = ui.mode === 'month' && (e.target.closest?.('.sheets [data-ev]') || [...document.querySelectorAll('.sheets .ribbon')].find(under)), p = el && planBy(el.dataset.ev); if (!p) return false;
  const from = el.dataset.at, day = cellAt(x, y) || from, grip = el.matches('.ends') && x > el.getBoundingClientRect().right - 16, span = (p.days || 1) - 1;
  const to = (px, py) => { const d = dayAt(px, py); return d && (grip ? (d < from ? from : d) : addDays(from, daysBetween(day, d))); };
  lift(e, { el, ghost: !grip, move: (px, py) => { const d = to(px, py); if (d) paint(grip ? from : d, grip ? d : addDays(d, span)); else paint(); }, drop: (px, py) => { const d = to(px, py); paint(); if (d) reschedule(p.id, from, grip ? { days: daysBetween(from, d) + 1 } : { date: d }); }, cancel: () => paint() });
  return true;
}
const holding = {
  onpointerdown: e => { taken = has('plans') && !e.button && takeEvent(e); if (taken) return; const d = e.pointerType === 'mouse' && e.button === 0 && has('plans') && ui.mode === 'month' && cellAt(e.clientX, e.clientY); held = d ? { from: d, to: d } : held; },
  onpointermove: e => { if (held && e.pointerType === 'mouse') { if (!e.buttons) { held = null; return paint(); } reach(cellAt(e.clientX, e.clientY)); } },
  oncontextmenu: e => { if (held?.on) e.preventDefault(); },
};
// Sliding a finger sideways over the calendar turns the page. The month moves with the finger, with its neighbour beside it.
const still = matchMedia('(prefers-reduced-motion: reduce)'), GAP = 12;
let hand = null;
function beside(n) {
  hand.next?.remove(); hand.n = n;
  hand.next = monthGrid(addMonths(ui.month, n)); hand.next.classList.add('beside'); hand.next.inert = true;
  hand.next.style.left = `${n * (hand.width + GAP)}px`; hand.box.append(hand.next);
}
const swipe = move => ({
  ontouchstart: e => {
    clearTimeout(held?.timer); held = null;
    const t0 = e.touches[0], d0 = e.touches.length === 1 && has('plans') && ui.mode === 'month' && cellAt(t0.clientX, t0.clientY);
    if (d0 && !taken) held = { from: d0, to: d0, x: t0.clientX, y: t0.clientY, timer: setTimeout(() => { if (!held || hand?.on) return; hand = null; held.on = true; paint(); navigator.vibrate?.(15); }, 420) };
    const area = e.touches.length === 1 && !hand?.busy && e.target.closest('.month, .year, .week');
    hand = area ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, box: area.closest('.sheets'), width: area.offsetWidth, dx: 0 } : hand?.busy ? hand : null;
  },
  ontouchmove: e => {
    if (dragging()) { hand = null; return; }
    if (held?.on) { e.preventDefault(); e.stopPropagation(); return reach(cellAt(e.touches[0].clientX, e.touches[0].clientY)); }
    if (held && Math.hypot(e.touches[0].clientX - held.x, e.touches[0].clientY - held.y) > 8) { clearTimeout(held.timer); held = null; }
    if (!hand || hand.busy) return;
    const x = e.touches[0].clientX - hand.x, y = e.touches[0].clientY - hand.y;
    if (!hand.on) { if (Math.abs(x) < 8 && Math.abs(y) < 8) return; if (Math.abs(x) < Math.abs(y) * 1.2) { hand = null; return; } hand.on = true; hand.box?.classList.add('sliding'); }
    hand.dx = x;
    if (!hand.box || still.matches || !x) return;
    if (hand.n !== (x < 0 ? 1 : -1)) beside(x < 0 ? 1 : -1);
    hand.box.style.transform = `translateX(${x}px)`;
  },
  ontouchend: e => {
    if (held?.on) { e.preventDefault(); return letGo(); }
    clearTimeout(held?.timer); held = null;
    if (!hand?.on || hand.busy) { if (!hand?.busy) hand = null; return; }
    const { dx, box, width, next, n } = hand, quick = Math.abs(dx) / (e.timeStamp - hand.at) > 0.35, go = Math.abs(dx) > (quick ? 24 : width * 0.3);
    if (!next) { hand = null; if (go) move(dx < 0 ? 1 : -1); return; }
    hand.busy = true;
    if (go) document.querySelector('.stepmonth h2').textContent = fmt(addMonths(ui.month, n), { month: 'long', year: 'numeric' });
    const time = { duration: go ? 190 : 160, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' };
    if (go) box.animate([{ height: `${box.offsetHeight}px` }, { height: `${next.offsetHeight}px` }], time);
    const done = () => { if (!hand) return; hand = null; if (go) return move(n); next.remove(); box.classList.remove('sliding'); box.style.transform = ''; };
    box.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${go ? -n * (width + GAP) : 0}px)` }], go ? time : { ...time, fill: 'none' }).finished.then(done, done);
  },
  ontouchcancel: () => { clearTimeout(held?.timer); held = null; paint(); if (!hand || hand.busy) return; hand.next?.remove(); hand.box?.classList.remove('sliding'); if (hand.box) hand.box.style.transform = ''; hand = null; },
});
function calendarPage() {
  if (!has('plans') && ui.mode === 'week') ui.mode = 'month';
  const year = ui.mode === 'year', week = ui.mode === 'week', days = week && weekDays();
  const move = n => { if (week) return pick(addDays(ui.date, n * 7)); ui.month = addMonths(ui.month, year ? n * 12 : n); requestRender(); };
  const modes = [has('plans') && ['week', 'Week'], ['month', 'Month'], ['year', 'Year']].filter(Boolean), what = year ? 'year' : week ? 'week' : 'month';
  return h('div', { class: 'calendar' + (week ? ' weekly' : '') },
    h('div', { class: 'board', ...swipe(move), ...holding },
      !week && can('chat.view') && act('chat.quick'),
      h('div', { class: 'bar' },
        h('div', { class: 'stepmonth' },
          h('button', { class: 'quiet', 'aria-label': `Previous ${what}`, onclick: () => move(-1) }, '‹'),
          h('h2', {}, year ? ui.month.slice(0, 4) : week ? weekTitle() : fmt(ui.month, { month: 'long', year: 'numeric' })),
          h('button', { class: 'quiet', 'aria-label': `Next ${what}`, onclick: () => move(1) }, '›')),
        h('div', { class: 'switch', role: 'group', 'aria-label': 'Calendar view' }, modes.map(([m, l]) => h('button', { 'aria-pressed': String(ui.mode === m), onclick: () => { ui.mode = m; if (m === 'week') ui.threefrom = ''; else ui.month = monthStart(ui.date); try { localStorage.setItem('daybook-view', m === 'week' ? 'week' : 'month'); } catch { /* blocked */ } requestRender(); } }, l)))),
      year ? yearView() : week ? weekView(pick) : monthView(),
      h('div', { class: 'legend' }, !week && legend(year),
        (week ? !days.includes(today()) : ui.date !== today() || ui.month !== monthStart(today())) && h('button', { class: 'gotoday', onclick: () => { ui.threefrom = ''; pick(today()); } }, 'Today'))),
    h('aside', { class: 'day', 'aria-label': 'Selected day' },
      h('header', { class: 'dayhead' }, h('div', {}, h('p', { class: 'meta' }, ui.date === today() ? 'Today' : fmt(ui.date, { year: 'numeric' })), h('h2', {}, fmt(ui.date, { weekday: 'long', day: 'numeric', month: 'long' }))), has('plans') && h('button', { class: 'primary', k: 'newevent', onclick: () => openPlan(null, ui.date) }, '+ Event')), themed() && !week && dayPicker(ui.date),
      enabled().filter(m => m.day).sort((a, b) => !!b.open - !!a.open || (ui.date > today() || week || (has('plans') && eventsOn(ui.date).length) ? (b.id === 'plans') - (a.id === 'plans') : 0)).map(section)),
    !year && !week && h('div', { class: 'beneath' }, counting(), can('memory.card') && act('memory.card'), comingUp()));
}

async function leave() { ui.leaving = ui.sparing = false; ui.setpage = ''; ui.view = 'calendar'; ui.chat = null; ui.sharecode = ui.sharedopen = ui.sharesaid = ui.noteopen = ''; await turnOff(); await signOut(); }

function signInPage() {
  const email = h('input', { k: 'email', type: 'email', autocomplete: 'username', required: true, value: ui.mail || '' });
  const password = h('input', { k: 'password', type: 'password', autocomplete: 'current-password', required: true });
  if (ui.second) {
    const code = h('input', { k: 'signcode', class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true });
    if (ui.sparing) return h('main', { class: 'signin' }, bao('happy'), h('h1', {}, 'Use your spare code'), spareForm(ui.second, async pass => { finish(pass); ui.second = null; link.state = 'connecting'; await sync(); }));
    return h('main', { class: 'signin' }, bao('happy'), h('h1', {}, 'One more step'), h('p', {}, 'Type the code from your authenticator app.'), h('form', {
      onsubmit: async e => {
        e.preventDefault(); if (ui.signing) return; ui.signError = ''; ui.signing = true; const digits = code.value.replace(/\D/g, ''); requestRender();
        try { finish(await withCode(ui.second, digits)); ui.second = null; settle(code); link.state = 'connecting'; await sync(); } catch (err) { ui.signError = say(err); }
        ui.signing = false; requestRender();
      },
    }, h('label', {}, 'Code', code), h('button', { class: 'primary', disabled: !!ui.signing }, ui.signing ? 'Checking…' : 'Sign in')), ui.signError && h('p', { class: 'error', role: 'alert' }, ui.signError),
    h('button', { class: 'quiet', onclick: () => { handBack(ui.second); ui.second = null; ui.signError = ''; requestRender(); } }, 'Use another account'), lostApp());
  }
  return h('main', { class: 'signin' }, bao('happy'), h('h1', {}, 'Sign in to Little Dumpling'),
    h('form', {
      onsubmit: async e => {
        e.preventDefault();
        ui.signError = ''; ui.signing = true;
        const mail = email.value.trim(), pass = password.value;
        requestRender();
        try { ui.second = await signIn(mail, pass); if (ui.second) { settle(password); ui.signing = false; return requestRender(); } ui.signError = ''; link.state = 'connecting'; await sync(); } catch (err) {
          ui.signError = err.code === 'invalid_credentials' ? 'That email and password don’t match.' : err.status ? err.message : 'Can’t reach the sign-in service. Check your connection.';
        }
        ui.signing = false;
        requestRender();
      },
    }, h('label', {}, 'Email', email), h('label', {}, 'Password', password), h('button', { class: 'primary', disabled: !!ui.signing }, ui.signing ? 'Signing in…' : 'Sign in')),
    ui.signError && h('p', { class: 'error', role: 'alert' }, ui.signError), h('button', { class: 'quiet', onclick: () => startReset(email.value.trim()) }, 'Forgot your password?'), h('p', { class: 'meta' }, 'By signing in you agree to the ', h('a', { href: 'terms.html' }, 'terms of use'), '. ', h('a', { href: 'privacy.html' }, 'Privacy')));
}
const setupPage = () => h('main', { class: 'signin' }, h('h1', {}, 'Almost ready'), h('p', {}, 'Little Dumpling needs its database address. Follow the setup steps in README.md, then add the two values to public/js/config.js.'));

const ICONS = {
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  meals: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1-4 5-4 9h4',
  goals: 'M6 21V4M6 4h12l-3 4 3 4H6',
  shopping: 'M3 11h18a9 9 0 0 1-5 8H8a9 9 0 0 1-5-8zM9 3v4M14 3v4',
  insights: 'M5 20v-7M12 20V5M19 20v-10',
  training: 'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10',
  study: 'M4 5c4-1 6 0 8 2 2-2 4-3 8-2v13c-4-1-6 0-8 2-2-2-4-3-8-2zM12 7v13',
  bao: 'M12 7c2 0 9 2.500 9 8 0 4-4 5-9 5s-9-1-9-5c0-5.500 7-8 9-8zM10.300 7.200C9.800 5 10.800 4 12 4s2.200 1 1.700 3.200M9 13.500v.6M15 13.500v.6M10.700 16q.7.8 1.300 0 .7.8 1.300 0',
  cycle: 'M19.500 9A8 8 0 1 0 20 12M20 4v5h-5M12 8.500c1.500 2 2.500 3.200 2.500 4.500a2.500 2.500 0 0 1-5 0c0-1.300 1-2.500 2.500-4.500z',
  notes: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h4',
  shared: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.300a6.500 6.500 0 0 1 3.500 5.700',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20 20',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
};
function icon(id) {
  if (!ICONS[id]) return null;
  return svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICONS[id] }));
}

try { if (localStorage.getItem('daybook-view') === 'week') ui.mode = 'week'; } catch { /* blocked */ }
let placed = false;
addEventListener('popstate', e => { document.querySelector('dialog[open]')?.close(); ui.view = e.state?.view || 'calendar'; ui.noteopen = ui.sharedopen = ui.setpage = ''; if (e.state?.open) ui[{ notes: 'noteopen', settings: 'setpage' }[ui.view] || 'sharedopen'] = e.state.open; ui.edit = null; requestRender(); scrollTo(0, 0); });

function app() {
  applyLooks();
  const hello = !['setup', 'locked'].includes(link.state) && welcoming();
  updatePal(!['setup', 'locked'].includes(link.state) && !hello);
  if (link.state === 'setup') return setupPage();
  if (resetting()) return resetPage(bao('happy'));
  if (link.state === 'locked') return signInPage();
  if (hello) return welcomePage(preview);
  const views = enabled().filter(m => m.view && (!m.needs || has(m.needs))), title = settings().title || 'Little Dumpling';
  if (!ui.started && link.state !== 'connecting') { ui.started = true; if (ui.view === 'calendar' && settings().start) ui.view = settings().start; }
  const view = views.find(m => m.id === ui.view), here = view?.id || (['settings', 'more'].includes(ui.view) || (ui.view === 'rate' && has('rating')) ? ui.view : 'calendar');
  const named = view ? moduleName(view) : { settings: 'Settings', more: 'More', rate: 'Rate the day' }[here]; document.title = named ? `${named} – ${title}` : title;
  // Each page gets a place in the browser's history, so the phone's Back button goes back a page instead of closing the app.
  const inside = (here === 'notes' ? ui.noteopen : here === 'shared' ? ui.sharedopen : here === 'settings' ? ui.setpage : '') || '';
  if (history.state?.view !== here || (history.state?.open || '') !== inside) history[placed ? 'pushState' : 'replaceState']({ view: here, open: inside }, '');
  placed = ui.started;
  if (here !== 'calendar') ui.told = false;
  const open = id => { ui.started = true; ui.view = id; ui.noteopen = ui.setpage = ''; ui.edit = null; ui.leaving = false; requestRender(); scrollTo(0, 0); };
  const dot = on => on && h('span', { class: 'news' }, h('span', { class: 'unseen' }, 'Something new')), fresh = m => !!m.fresh?.();
  const tab = (id, name, extra = '', news) => h('button', { class: extra, 'aria-current': here === id ? 'page' : null, onclick: () => open(id) }, icon(id), h('span', {}, name), dot(news));
  const n = waiting(), menu = views.filter(m => !m.corner), rest = menu.slice(3);
  const status = { online: n ? 'Saving…' : '', offline: n ? `Offline. ${n} ${n === 1 ? 'change' : 'changes'} saved here` : 'Offline', error: link.error }[link.state] ?? 'Warming the pot…';
  const more = () => h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'More')), h('div', { class: 'moregrid' }, rest.map(m => h('button', { k: 'more' + m.id, 'data-id': m.id, onpointerdown: e => arrange(e, e.currentTarget, { done: ids => set('settings', { type: 'settings', order: [...menu.slice(0, 3).map(x => x.id), ...ids, ...allModules().map(x => x.id).filter(x => !menu.some(y => y.id === x))] }) }), onclick: () => open(m.id) }, icon(m.id), h('strong', {}, moduleName(m)), h('span', { class: 'meta' }, m.about), dot(fresh(m)))), h('button', { onclick: () => open('settings') }, icon('settings'), h('strong', {}, 'Settings'), h('span', { class: 'meta' }, 'Paint, paper, names and the quiet machinery.'))), rest.length > 1 && h('p', { class: 'meta' }, 'Hold one and drag it to put it somewhere else.'));
  return h('div', { class: 'shell' },
    h('button', { class: 'skip', onclick: () => { const m = document.querySelector('main'); m.tabIndex = -1; m.focus(); } }, 'Skip to the page'),
    h('header', { class: 'top' }, h('h1', {}, title), h('nav', { 'aria-label': 'Main' }, tab('calendar', 'Calendar'), menu.map((m, i) => tab(m.id, moduleName(m), i > 2 ? 'wideonly' : '', fresh(m))), h('button', { class: 'phoneonly', 'aria-current': here === 'more' || here === 'settings' || rest.some(m => m.id === here) ? 'page' : null, onclick: () => open('more') }, icon('more'), h('span', {}, 'More'), dot(rest.some(fresh)))),
      h('div', { class: 'topend' }, h('span', { class: 'status ' + link.state, role: 'status' }, status), has('search') && h('button', { class: 'looking', 'aria-label': 'Search', title: 'Search', 'aria-current': here === 'search' ? 'page' : null, onclick: () => { ui.findopen = false; open('search'); } }, icon('search')), tab('settings', 'Settings', 'wideonly'))),
    h('main', {}, view ? view.view() : here === 'settings' ? settingsPage(leave) : here === 'more' ? more() : here === 'rate' ? quickRate() : calendarPage()));
}

// Another site must not be able to show Little Dumpling inside its own page and trick you into tapping things.
if (window.top === window.self) mount(document.getElementById('app'), app); else document.getElementById('app').textContent = 'Open Little Dumpling in its own tab.';
sync().then(() => refreshGoogle());
// Roll over to the new day if the app was left open overnight.
let day = today();
setInterval(() => { if (today() !== day) { if (ui.date === day) pick(today()); day = today(); requestRender(); } }, 30000);

if ('serviceWorker' in navigator) {
  const only = globalThis.trustedTypes?.createPolicy('daybook', { createScriptURL: () => 'sw.js' }); // the one script address the page may make
  navigator.serviceWorker.register(only ? only.createScriptURL('') : 'sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.view) show(e.data.view); });
}
// The app icon's shortcuts for something new wait until your things are here, so it's saved with the rest.
function startNew(what, tries = 0) {
  if (link.state === 'setup' || tries > 240) return;
  if (['connecting', 'locked'].includes(link.state) || welcoming()) return void setTimeout(() => startNew(what, tries + 1), 250);
  ui.started = true; if (what === 'note' && can('notes.new')) act('notes.new'); else { ui.view = 'calendar'; pick(today()); if (what === 'event' && has('plans')) openPlan(null, today()); }
}
// A tapped reminder says which page it's about.
function show(view) {
  if (view === 'event' || view === 'note') return startNew(view);
  ui.started = true; ui.view = view; ui.edit = null; doTapped();
  if (view === 'bao') ui.baotab = 'talk';
  if (view === 'calendar') pick(today()); else requestRender();
}
// A button on a notification, left here by sw.js. Waits until your things are loaded, and ignores old ones.
async function doTapped(tries = 0) {
  if (!('caches' in window)) return;
  if (link.state !== 'online' && tries < 40) return void setTimeout(() => doTapped(tries + 1), 250);
  if (['setup', 'locked'].includes(link.state)) return;
  const box = await caches.open('daybook-app'), note = await box.match('tapped');
  if (!note) return;
  await box.delete('tapped');
  const all = await note.json(), { act: what, tag, at } = all, [kind, ...rest] = tag.split(':'), date = rest.at(-1);
  if (Date.now() - at > 6e5) return;
  if (what === 'later') snooze(all);
  else if (kind === 'note') { if (can('notes.open') && get(rest.join(':'))) act('notes.open', rest.join(':')); }
  else if (kind === 'plan' && what === 'done') {
    const id = rest.slice(0, -1).join(':'), plan = planBy(id), done = `done:${id}:${date}`;
    if (plan) { set(done, { type: 'done', on: true }); toast(`Ticked “${plan.title}”`, () => set(done, { on: false })); }
  } else if (kind === 'shared') { if (ui.view === 'shared' && date !== 'link') { ui.sharedopen = date; requestRender(); } }
  else if (kind === 'step' && what === 'done') { const s = get(rest.join(':')); if (s && !s.done) act('goals.finish', rest.join(':')); }
  else if (kind === 'rate') { const id = 'day:' + date, old = get(id)?.rating || 0; set(id, { type: 'day', date, rating: what === 'good' ? 4 : 1 }); pick(date); toast(`${fmt(date, { weekday: 'long' })} is ${levelName(what === 'good' ? 4 : 1).toLowerCase()}`, () => set(id, { rating: old })); }
  else if (kind === 'study' && can('study.start')) act('study.start', { goal: '', minutes: 25 });
  else if (kind === 'checkin' && can('chat.checkin')) act('chat.checkin');
}
takeLink(); addEventListener('hashchange', takeLink);
const asked = new URLSearchParams(location.search).get('view');
if (asked) { history.replaceState(null, '', location.pathname); show(asked); }
