// Day rating: the heat on the calendar.
import { register, all, get, set, h, ui, settings, can, requestRender } from '../core.js';
import { sticker } from './bao.js';

export const LEVELS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
export const levelName = n => settings().words?.[n - 1] || LEVELS[n - 1];
export const stickerOn = date => { const s = get('day:' + date)?.sticker; return s && get(s); };
export const ratingOf = date => get('day:' + date)?.rating || 0;

register({
  id: 'rating', name: 'Day rating', about: 'Rate each day to colour the calendar.',
  signals: [
    { id: 'rating.good', label: 'Good or great days', count: d => (ratingOf(d) >= 4 ? 1 : 0) },
    { id: 'rating.rated', label: 'Days rated', count: d => (ratingOf(d) ? 1 : 0) },
  ],
  open: true,
  day(date) {
    const day = get('day:' + date) || {};
    const save = patch => set('day:' + date, { type: 'day', date, ...patch });
    const drawings = can('bao.on') ? all('drawing') : [], stuck = stickerOn(date);
    return [
      h('div', { class: 'scale', role: 'group', 'aria-label': 'Rate this day' }, LEVELS.map((_, i) => {
        const name = levelName(i + 1);
        const on = day.rating === i + 1;
        return h('button', { class: `heat${i + 1}`, k: 'rate' + i, 'aria-pressed': String(on), title: on ? 'Tap again to clear' : name, onclick: () => save({ rating: on ? 0 : i + 1 }) }, name);
      })),
      h('textarea', { maxlength: 5000, k: 'note' + date, rows: day.note ? 2 : 1, 'aria-label': 'Note about the day', placeholder: 'Note about the day', value: day.note || '', onchange: e => save({ note: e.target.value.trim() }) }),
      drawings.length > 0 && h('div', { class: 'stick' }, stuck ? h('button', { class: 'quiet', onclick: () => save({ sticker: '' }) }, sticker(stuck), 'Peel off') : h('button', { class: 'quiet', 'aria-expanded': String(!!ui.open.stick), onclick: () => { ui.open.stick = !ui.open.stick; requestRender(); } }, 'Stick a drawing on this day'),
        ui.open.stick && !stuck && h('div', { class: 'stickers' }, drawings.map(d => h('button', { 'aria-label': `Stick ${d.name}`, onclick: () => { ui.open.stick = false; save({ sticker: d.id }); } }, sticker(d)))))];
  },
});
