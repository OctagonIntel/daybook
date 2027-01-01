// Shopping: one list, filled by hand or by Meals.
import { register, all, getAny, put, set, newId, remove, settle, h } from '../core.js';

const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();

register({
  id: 'shopping', name: 'Shopping', about: 'A list you can fill by hand or from planned meals.',
  actions: {
    // Returns how many were new. Anything already added (or bought and cleared) for that meal is left alone.
    'shopping.add'(items) {
      const ops = new Map();
      for (const i of items) {
        const id = `shop:${i.source}:${norm(i.text)}`.slice(0, 300);
        const old = getAny(id);
        if (!old || old.deleted) ops.set(id, { id, patch: { type: 'shop', text: i.text, from: i.from, got: false, cleared: false, deleted: false } });
      }
      if (ops.size) put(...ops.values());
      return ops.size;
    },
  },
  view() {
    const groups = new Map();
    for (const i of all('shop')) if (!i.cleared) groups.set(norm(i.text), [...(groups.get(norm(i.text)) || []), i]);
    const list = [...groups.values()].map(items => ({ items, text: items[0].text, got: items.every(i => i.got), from: items.map(i => i.from).filter(Boolean).join(' · ') }))
      .sort((a, b) => a.got - b.got || a.text.localeCompare(b.text));
    const got = list.filter(g => g.got);
    const text = h('input', { k: 'shopnew', 'aria-label': 'Item', placeholder: 'Add an item', maxlength: 200 });
    return h('div', { class: 'page' },
      h('div', { class: 'bar' }, h('h2', {}, 'Shopping'),
        got.length > 0 && h('button', { onclick: () => put(...got.flatMap(g => g.items).map(i => ({ id: i.id, patch: { cleared: true } }))) }, `Clear ${got.length} bought`)),
      h('form', { class: 'row add', onsubmit: e => { e.preventDefault(); const v = text.value.trim(); if (!v) return; text.value = ''; settle(text); set(newId('shop'), { type: 'shop', text: v, got: false }); } },
        text, h('button', { class: 'primary' }, 'Add')),
      list.length ? h('ul', { class: 'list' }, list.map(g => {
        const box = h('input', { type: 'checkbox', k: 'got' + norm(g.text), 'aria-label': `Bought: ${g.text}`, onchange: e => put(...g.items.map(i => ({ id: i.id, patch: { got: e.target.checked } }))) });
        box.checked = g.got;
        return h('li', { class: g.got ? 'done' : '' },
          h('label', { class: 'itemtext' }, box, h('span', {}, h('span', { class: 'title' }, g.text + (g.items.length > 1 ? ` ×${g.items.length}` : '')), h('span', { class: 'meta' }, g.from))),
          h('button', { class: 'quiet', 'aria-label': `Remove ${g.text}`, onclick: () => remove(g.items.map(i => i.id), `${g.text} removed`) }, '×'));
      })) : h('p', { class: 'empty' }, 'Nothing to buy. Add an item here, or plan meals and send their ingredients over.'));
  },
});
