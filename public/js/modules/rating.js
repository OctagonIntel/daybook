// Day rating: the heat on the calendar.
import { register, get, set, h } from '../core.js';

export const LEVELS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
export const ratingOf = date => get('day:' + date)?.rating || 0;

register({
  id: 'rating', name: 'Day rating', about: 'Rate each day to colour the calendar.',
  signals: [
    { id: 'rating.good', label: 'Good or great days', count: d => (ratingOf(d) >= 4 ? 1 : 0) },
    { id: 'rating.rated', label: 'Days rated', count: d => (ratingOf(d) ? 1 : 0) },
  ],
  day(date) {
    const day = get('day:' + date) || {};
    const save = patch => set('day:' + date, { type: 'day', date, ...patch });
    return h('section', { class: 'block' },
      h('h3', {}, 'How was the day?'),
      h('div', { class: 'scale', role: 'group', 'aria-label': 'Rate this day' }, LEVELS.map((name, i) => {
        const on = day.rating === i + 1;
        return h('button', { class: `heat${i + 1}`, k: 'rate' + i, 'aria-pressed': String(on), title: on ? 'Tap again to clear' : name, onclick: () => save({ rating: on ? 0 : i + 1 }) }, name);
      })),
      h('textarea', { maxlength: 5000, k: 'note' + date, rows: 2, 'aria-label': 'Note about the day', placeholder: 'Note about the day', value: day.note || '', onchange: e => save({ note: e.target.value.trim() }) }));
  },
});
