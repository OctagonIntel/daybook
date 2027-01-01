// Day rating: the heat on the calendar, with a note and last night's sleep.
import { register, all, get, set, h, ui, settings, can, today, addDays, fmt, requestRender } from '../core.js';
import { sticker } from './bao.js';
import { slept, hours, usualTimes } from '../sleep.js';
import { asksCare, careButton, carePanel, medsOn, taken, symptomsOn } from './care-day.js';

export const LEVELS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
export const levelName = n => settings().words?.[n - 1] || LEVELS[n - 1];
export const stickerOn = date => { const s = get('day:' + date)?.sticker; return s && get(s); };
export const ratingOf = date => get('day:' + date)?.rating || 0;

const save = (date, patch) => set('day:' + date, { type: 'day', date, ...patch });
const scale = date => { const now = ratingOf(date); return h('div', { class: 'scale', role: 'group', 'aria-label': 'Rate this day' }, LEVELS.map((_, i) => { const name = levelName(i + 1), on = now === i + 1; return h('button', { class: `heat${i + 1}`, k: 'rate' + i, 'aria-pressed': String(on), title: on ? 'Tap again to clear' : name, onclick: () => save(date, { rating: on ? 0 : i + 1 }) }, name); })); };
const asksSleep = () => !settings().nosleep, sleepOn = date => (asksSleep() ? slept(get('day:' + date)) : null);
// The night before this day. Opening it fills in your usual times, so most mornings it's one tap or a small change.
function sleepButton(date) {
  const n = sleepOn(date), key = 'sleep' + date;
  return h('button', { class: 'quiet', k: key, 'aria-expanded': String(!!ui.open[key]), onclick: () => { const open = !ui.open[key]; ui.open[key] = open; if (open && !n) save(date, usualTimes(all('day'), date)); else requestRender(); } }, n ? `Slept ${hours(n)}` : 'Add sleep');
}
function sleepTimes(date) {
  const d = get('day:' + date) || {}, key = 'sleep' + date;
  if (!asksSleep() || !ui.open[key]) return null;
  const time = (label, k) => h('label', {}, label, h('input', { type: 'time', k: k + date, value: d[k] || '', onchange: e => e.target.value && save(date, { [k]: e.target.value }) }));
  return h('div', { class: 'sleeptimes' }, time('Asleep', 'bed'), time('Awake', 'up'), h('button', { class: 'quiet', onclick: () => { ui.open[key] = false; save(date, { bed: '', up: '' }); } }, 'Clear'));
}
// One question on its own page, for the shortcut on the app's icon and the evening reminder.
export function quickRate() {
  const t = today(), date = ui.quickday === 'before' ? addDays(t, -1) : t, n = ratingOf(date), day = (v, l) => h('button', { 'aria-pressed': String((ui.quickday || 'today') === v), onclick: () => { ui.quickday = v; requestRender(); } }, l);
  return h('div', { class: 'page quickrate' }, h('h2', {}, n ? `Saved as ${levelName(n)}` : ui.quickday === 'before' ? 'How was yesterday?' : 'How was today?'), h('p', { class: 'meta' }, fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })),
    scale(date), h('div', { class: 'row' }, h('div', { class: 'switch', role: 'group', 'aria-label': 'Which day' }, day('today', 'Today'), day('before', 'Yesterday')), asksSleep() && sleepButton(date)), sleepTimes(date),
    h('button', { class: n ? 'primary' : 'quiet', onclick: () => { ui.quickday = ''; ui.view = 'calendar'; requestRender(); } }, n ? 'Done' : 'Open the calendar'));
}

register({
  id: 'rating', name: 'Day rating', about: 'One tap gives the day its colour. Sleep, medicine and symptoms sit here too.',
  signals: [
    { id: 'rating.good', label: 'Good or great days', count: d => (ratingOf(d) >= 4 ? 1 : 0) },
    { id: 'rating.rated', label: 'Days rated', count: d => (ratingOf(d) ? 1 : 0) },
    { id: 'rating.meds', label: 'Medicine taken', count: d => medsOn(d).filter(m => taken(m, d)).length },
  ],
  measures: [{ id: 'rating.sleep', label: 'Hours of sleep', value: d => sleepOn(d), show: hours }, { id: 'rating.symptoms', label: 'Symptoms', value: d => (asksCare() && (ratingOf(d) || symptomsOn(d).length) ? symptomsOn(d).length : null) }],
  open: true, actions: { 'rating.on': () => true },
  day(date) {
    const day = get('day:' + date) || {};
    const drawings = can('bao.on') ? all('drawing') : [], stuck = stickerOn(date);
    return [
      scale(date),
      h('textarea', { maxlength: 5000, k: 'note' + date, rows: day.note ? 2 : 1, 'aria-label': 'Note about the day', placeholder: 'Note about the day', value: day.note || '', onchange: e => save(date, { note: e.target.value.trim() }) }),
      (asksSleep() || asksCare() || drawings.length > 0) && h('div', { class: 'stick' }, asksSleep() && sleepButton(date), asksCare() && careButton(date), sleepTimes(date), carePanel(date), drawings.length > 0 && (stuck ? h('button', { class: 'quiet', onclick: () => save(date, { sticker: '' }) }, sticker(stuck), 'Peel off') : h('button', { class: 'quiet', 'aria-expanded': String(!!ui.open.stick), onclick: () => { ui.open.stick = !ui.open.stick; requestRender(); } }, 'Stick a drawing on this day')),
        ui.open.stick && !stuck && h('div', { class: 'stickers' }, drawings.map(d => h('button', { 'aria-label': `Stick ${d.name}`, onclick: () => { ui.open.stick = false; save(date, { sticker: d.id }); } }, sticker(d)))))];
  },
});
