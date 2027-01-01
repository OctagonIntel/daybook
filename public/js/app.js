// The shell: calendar, year heat map, day panel, settings. Modules fill in the rest.
import { h, ui, mount, requestRender, enabled, allModules, settings, set, today, addDays, addMonths, monthStart, monthEnd, weekStart, range, fmt, link, sync, waiting, signOut, exportData, toast } from './core.js';
import { user, signIn } from './cloud.js';
import { ratingOf, LEVELS } from './modules/rating.js';
import './modules/plans.js';
import './modules/meals.js';
import './modules/goals.js';
import './modules/shopping.js';
import './modules/insights.js';
// To add a module: create modules/yours.js, call register({...}) in it, and import it here.

const has = id => enabled().some(m => m.id === id);
const heat = date => (has('rating') ? ratingOf(date) : 0);
const describe = date => fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (heat(date) ? `, ${LEVELS[heat(date) - 1]}` : '');

function pick(date) { ui.date = date; ui.month = monthStart(date); ui.edit = null; ui.mealDate = null; requestRender(); }
const grid = month => { const a = weekStart(month); return range(a, addDays(weekStart(monthEnd(month)), 6)); };
const weekdays = style => range(weekStart(today()), addDays(weekStart(today()), 6)).map(d => h('span', {}, fmt(d, { weekday: style })));

function arrows(e) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (!step) return;
  e.preventDefault();
  pick(addDays(ui.date, step));
  setTimeout(() => document.querySelector('.cell[aria-pressed=true]')?.focus(), 20);
}
function monthView() {
  return [
    h('div', { class: 'names', 'aria-hidden': 'true' }, weekdays('short')),
    h('div', { class: 'month', onkeydown: arrows }, grid(ui.month).map(d => {
      const marks = enabled().flatMap(m => m.marks?.(d) || []);
      return h('button', {
        class: `cell heat${heat(d)}` + (d.slice(0, 7) !== ui.month.slice(0, 7) ? ' out' : '') + (d === today() ? ' now' : ''),
        k: 'c' + d, tabindex: d === ui.date || (ui.date.slice(0, 7) !== ui.month.slice(0, 7) && d === ui.month) ? 0 : -1,
        'aria-pressed': String(d === ui.date), 'aria-label': describe(d) + (marks.length ? `, ${marks.length} ${marks.length === 1 ? 'entry' : 'entries'}` : ''), onclick: () => pick(d),
      },
        h('span', { class: 'num' }, String(Number(d.slice(8)))),
        h('span', { class: 'titles' }, marks.slice(0, 3).map(m => h('span', { class: m.kind + (m.done ? ' did' : '') }, m.text)), marks.length > 3 && h('span', { class: 'extra' }, `+${marks.length - 3} more`)),
        h('span', { class: 'dots' }, [...new Set(marks.map(m => m.kind))].map(k => h('i', { class: k }))));
    })),
  ];
}
function yearView() {
  const year = ui.month.slice(0, 4);
  const rated = range(year + '-01-01', year + '-12-31').map(heat).filter(Boolean);
  return [
    h('p', { class: 'meta' }, rated.length ? `${rated.length} ${rated.length === 1 ? 'day' : 'days'} rated, averaging ${(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1)} out of 5.` : 'No days rated this year yet.'),
    h('div', { class: 'year' }, Array.from({ length: 12 }, (_, i) => addMonths(year + '-01-01', i)).map(m => h('section', {},
      h('button', { class: 'quiet monthname', onclick: () => { ui.month = m; ui.mode = 'month'; requestRender(); } }, fmt(m, { month: 'long' })),
      h('div', { class: 'mini' }, grid(m).map(d => d.slice(0, 7) !== m.slice(0, 7) ? h('span') : h('button', {
        class: `heat${heat(d)}` + (d === today() ? ' now' : ''), tabindex: -1, 'aria-pressed': String(d === ui.date), 'aria-label': describe(d), title: describe(d), onclick: () => pick(d),
      })))))),
  ];
}
function calendarPage() {
  const year = ui.mode === 'year';
  const move = n => { ui.month = addMonths(ui.month, year ? n * 12 : n); requestRender(); };
  return h('div', { class: 'calendar' },
    h('div', { class: 'board' },
      h('div', { class: 'bar' },
        h('div', { class: 'stepmonth' },
          h('button', { class: 'quiet', 'aria-label': year ? 'Previous year' : 'Previous month', onclick: () => move(-1) }, '‹'),
          h('h2', {}, year ? ui.month.slice(0, 4) : fmt(ui.month, { month: 'long', year: 'numeric' })),
          h('button', { class: 'quiet', 'aria-label': year ? 'Next year' : 'Next month', onclick: () => move(1) }, '›')),
        h('div', { class: 'switch', role: 'group', 'aria-label': 'Calendar view' }, [['month', 'Month'], ['year', 'Year']].map(([m, l]) => h('button', { 'aria-pressed': String(ui.mode === m), onclick: () => { ui.mode = m; requestRender(); } }, l)))),
      year ? yearView() : monthView(),
      h('div', { class: 'legend' }, has('rating') && LEVELS.map((l, i) => h('span', { 'aria-hidden': 'true' }, h('i', { class: `heat${i + 1}` }), l)),
        (ui.date !== today() || ui.month !== monthStart(today())) && h('button', { class: 'gotoday', onclick: () => pick(today()) }, 'Today'))),
    h('aside', { class: 'day', 'aria-label': 'Selected day' },
      h('header', {}, h('p', { class: 'meta' }, ui.date === today() ? 'Today' : fmt(ui.date, { year: 'numeric' })), h('h2', {}, fmt(ui.date, { weekday: 'long', day: 'numeric', month: 'long' }))),
      enabled().map(m => m.day?.(ui.date))));
}

function download() {
  const a = h('a', { href: URL.createObjectURL(new Blob([exportData()], { type: 'application/json' })), download: `daybook-${today()}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function settingsPage() {
  const off = settings().off || {};
  const tick = (label, about, checked, change) => {
    const box = h('input', { type: 'checkbox', k: 'set' + label, onchange: e => change(e.target.checked) });
    box.checked = checked;
    return h('li', {}, h('label', { class: 'itemtext' }, box, h('span', {}, h('span', { class: 'title' }, label), h('span', { class: 'meta' }, about))));
  };
  return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Settings')),
    h('section', { class: 'block' }, h('h3', {}, 'Your devices'),
      h('p', {}, 'On your phone or another computer, open ', h('strong', { class: 'address' }, location.origin + location.pathname), ' and sign in. Use “Add to Home Screen” or “Install” in the browser menu to keep it like an app.')),
    h('section', { class: 'block' }, h('h3', {}, 'Modules'), h('p', { class: 'meta' }, 'Switching one off hides it everywhere and keeps its data.'),
      h('ul', { class: 'list' }, allModules().map(m => tick(m.name, m.about, !off[m.id], v => set('settings', { type: 'settings', off: { ...off, [m.id]: !v } }))))),
    h('section', { class: 'block' }, h('h3', {}, 'Calendar'), h('ul', { class: 'list' }, tick('Start weeks on Sunday', '', !!settings().sunday, v => set('settings', { type: 'settings', sunday: v })))),
    h('section', { class: 'block' }, h('h3', {}, 'Your data'),
      h('p', { class: 'meta' }, 'Stored in your Supabase database, with a copy on this device so it works offline. Download a copy now and then as a backup.'),
      h('div', { class: 'row' }, h('button', { onclick: download }, 'Download a copy'))),
    h('section', { class: 'block' }, h('h3', {}, 'Account'), h('p', { class: 'meta' }, `Signed in as ${user()?.email || ''}`),
      h('div', { class: 'row' }, ui.leaving
        ? [h('p', { class: 'error' }, `${waiting()} unsynced ${waiting() === 1 ? 'change' : 'changes'} on this device will be lost.`), h('button', { class: 'danger', onclick: leave }, 'Sign out anyway'), h('button', { onclick: () => { ui.leaving = false; requestRender(); } }, 'Stay signed in')]
        : h('button', { onclick: () => { if (waiting()) { ui.leaving = true; requestRender(); } else leave(); } }, 'Sign out'))));
}
function leave() { ui.leaving = false; ui.view = 'calendar'; signOut(); }

function signInPage() {
  const email = h('input', { k: 'email', type: 'email', autocomplete: 'username', required: true });
  const password = h('input', { k: 'password', type: 'password', autocomplete: 'current-password', required: true });
  return h('main', { class: 'signin' }, h('h1', {}, 'Sign in to Daybook'),
    h('form', {
      onsubmit: async e => {
        e.preventDefault();
        ui.signError = '';
        try { await signIn(email.value.trim(), password.value); ui.signError = ''; link.state = 'connecting'; await sync(); } catch (err) {
          ui.signError = err.code === 'invalid_credentials' ? 'That email and password don’t match.' : err.status ? err.message : 'Can’t reach the sign-in service. Check your connection.';
        }
        requestRender();
      },
    }, h('label', {}, 'Email', email), h('label', {}, 'Password', password), h('button', { class: 'primary' }, 'Sign in')),
    ui.signError && h('p', { class: 'error', role: 'alert' }, ui.signError));
}
const setupPage = () => h('main', { class: 'signin' }, h('h1', {}, 'Almost ready'), h('p', {}, 'Daybook needs its database address. Follow the setup steps in README.md, then add the two values to public/js/config.js.'));

const ICONS = {
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  meals: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1-4 5-4 9h4',
  goals: 'M6 21V4M6 4h12l-3 4 3 4H6',
  shopping: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  insights: 'M5 20v-7M12 20V5M19 20v-10',
};
function icon(id) {
  if (!ICONS[id]) return null;
  const make = (tag, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
  const svg = make('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  svg.append(make('path', { d: ICONS[id] }));
  return svg;
}

function app() {
  if (link.state === 'setup') return setupPage();
  if (link.state === 'locked') return signInPage();
  const views = enabled().filter(m => m.view && (!m.needs || has(m.needs)));
  const view = views.find(m => m.id === ui.view);
  const open = id => { ui.view = id; ui.edit = null; ui.leaving = false; requestRender(); scrollTo(0, 0); };
  const tab = (id, name) => h('button', { 'aria-current': (view?.id || (ui.view === 'settings' ? 'settings' : 'calendar')) === id ? 'page' : null, onclick: () => open(id) }, icon(id), name);
  const n = waiting();
  const status = { online: n ? 'Saving…' : 'Synced', offline: n ? `Offline. ${n} ${n === 1 ? 'change' : 'changes'} saved here` : 'Offline', error: link.error }[link.state] || 'Connecting…';
  return h('div', { class: 'shell' },
    h('header', { class: 'top' }, h('h1', {}, 'Daybook'), h('nav', { 'aria-label': 'Main' }, tab('calendar', 'Calendar'), views.map(m => tab(m.id, m.name))),
      h('div', { class: 'topend' }, h('span', { class: 'status ' + link.state, role: 'status' }, status), tab('settings', 'Settings'))),
    h('main', {}, view ? view.view() : ui.view === 'settings' ? settingsPage() : calendarPage()));
}

mount(document.getElementById('app'), app);
sync();
// Roll over to the new day if the app was left open overnight.
let day = today();
setInterval(() => { if (today() !== day) { if (ui.date === day) pick(today()); day = today(); requestRender(); } }, 30000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
