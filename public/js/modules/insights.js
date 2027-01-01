// Insights: sets the day ratings beside whatever the other modules counted.
import { register, h, today, addDays, range, fmt, weekday, weekStart, signals } from '../core.js';
import { ratingOf, LEVELS } from './rating.js';

const mean = a => a.reduce((t, x) => t + x, 0) / a.length;
const MIN = 3;

register({
  id: 'insights', name: 'Insights', about: 'See what your better days have in common.', needs: 'rating',
  view() {
    const days = range(addDays(today(), -89), today()).filter(ratingOf);
    const bar = (label, value, n) => h('div', { class: 'barrow' }, h('span', {}, label),
      h('div', { class: 'track' }, value > 0 && h('div', { class: `fill heat${Math.round(value)}`, vars: { pct: (value / 5) * 100 + '%' } })),
      h('span', { class: 'count' }, value ? value.toFixed(1) : '–', h('span', { class: 'meta' }, ` ${n} ${n === 1 ? 'day' : 'days'}`)));
    const body = [];
    if (days.length < 5) {
      body.push(h('p', { class: 'empty' }, `Rate ${5 - days.length} more ${5 - days.length === 1 ? 'day' : 'days'} to see patterns here.`));
    } else {
      const avg = mean(days.map(ratingOf));
      body.push(h('p', { class: 'lead' }, `${days.length} days rated in the last 90. Your average is ${avg.toFixed(1)} out of 5 (${LEVELS[Math.round(avg) - 1].toLowerCase()}).`));
      const pairs = signals().filter(s => !s.goalOnly && !s.id.startsWith('rating.')).map(s => {
        const yes = days.filter(d => s.count(d) > 0), no = days.filter(d => !s.count(d));
        return { label: s.insight || s.label, yes, no };
      }).filter(p => p.yes.length >= MIN && p.no.length >= MIN);
      body.push(h('section', { class: 'block' }, h('h3', {}, 'Days with and without'),
        pairs.length ? pairs.map(p => h('div', { class: 'pair' }, h('h4', {}, p.label), bar('With', mean(p.yes.map(ratingOf)), p.yes.length), bar('Without', mean(p.no.map(ratingOf)), p.no.length)))
          : h('p', { class: 'empty' }, `Comparisons appear once you have at least ${MIN} rated days with something done and ${MIN} without.`),
        pairs.length > 0 && h('p', { class: 'meta' }, 'This shows what happens together, not what causes what.')));
      const first = weekStart(today());
      body.push(h('section', { class: 'block' }, h('h3', {}, 'By weekday'), range(first, addDays(first, 6)).map(d => {
        const same = days.filter(x => weekday(x) === weekday(d));
        return bar(fmt(d, { weekday: 'short' }), same.length ? mean(same.map(ratingOf)) : 0, same.length);
      })));
    }
    return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Insights')), body);
  },
});
