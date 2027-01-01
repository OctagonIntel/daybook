// A row of columns with one optional target line. Hover, tap or focus a column to read it.
import { h } from '../core.js';

// items: { key, tick, say, n, kind }; n null means no data. aim: { n, text }.
export function columns({ id, items, aim, top, summary }) {
  const max = top || Math.max(aim?.n || 0, ...items.map(i => i.n || 0)) || 1;
  const caption = h('p', { class: 'meta caption' }, summary);
  const show = text => () => { caption.textContent = text; };
  return h('div', { class: 'timeline' },
    h('div', { class: 'bars', onpointerleave: show(summary) },
      h('div', { class: 'plot', vars: aim && { goal: (aim.n / max) * 100 + '%' } },
        items.map(i => h('button', { class: `slot ${i.kind || ''}`, k: id + i.key, 'aria-label': i.say, onpointerenter: show(i.say), onfocus: show(i.say), onclick: show(i.say) },
          i.n > 0 && h('i', { vars: { tall: (i.n / max) * 100 + '%' } }))),
        aim && h('span', { class: 'aim', 'aria-hidden': 'true' }, aim.text)),
      h('div', { class: 'ticks', 'aria-hidden': 'true' }, h('span', {}, items[0].tick), h('span', { class: 'last' }, items.at(-1).tick))),
    caption);
}
export const tile = (value, label, note) => h('div', { class: 'tile' }, h('strong', {}, value), h('span', {}, label), note && h('span', { class: 'meta' }, note));
