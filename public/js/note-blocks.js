// Pictures, tables and dividers inside a note: how they look, and the tools for the one you picked.
import { h, svg } from './core.js';
import { picEl } from './pictures.js';

const WAVE = 'M0 5' + 'q5-7 10 0t10 0'.repeat(12);
const divider = way => h('span', { class: `rule ${way}`, 'aria-hidden': 'true' }, way === 'wave' && svg('svg', { viewBox: '0 0 240 10', preserveAspectRatio: 'xMidYMid slice' }, svg('path', { d: WAVE, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' })));
const NAMES = { i: 'Picture', t: 'Table', r: 'Divider' };

// One block on the page. "on" has what to do when it's touched.
export function blockEl(l, on) {
  const { t, x } = l, box = h('div', { class: `bk ${t === 'i' ? `size-${x.size} at-${x.at} frame-${x.frame}` : ''}`, 'data-t': t, 'data-x': JSON.stringify(x), contenteditable: 'false' });
  if (t === 't') {
    // Each cell grows with its words: an invisible copy of them sits behind the box you type in.
    const cell = (v, r, c) => {
      const wrap = h('span', { class: 'cellwrap', 'data-v': v }), a = h('textarea', { rows: 1, maxlength: 500, 'data-cell': `${r}:${c}`, 'aria-label': `Row ${r + 1}, column ${c + 1}`, spellcheck: 'true' });
      a.value = v;
      a.addEventListener('input', e => { e.stopPropagation(); wrap.dataset.v = a.value; on.cell(a, r, c, a.value); });
      a.addEventListener('focus', () => on.pick(a, { r, c }));
      a.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); on.more(a, r, c); }
        else if ((e.ctrlKey || e.metaKey) && 'zy'.includes(e.key.toLowerCase())) { e.preventDefault(); on.undo(e.key.toLowerCase() === 'z' && !e.shiftKey); }
      });
      wrap.append(a); return wrap;
    };
    box.append(h('div', { class: 'tablescroll' }, h('table', { class: `notetable ${x.head ? 'head' : ''} ${x.tint && 'tint' + x.tint}` }, h('tbody', {}, x.rows.map((row, r) => h('tr', {}, row.map((v, c) => h(x.head && !r ? 'th' : 'td', {}, cell(v, r, c)))))))));
    return box;
  }
  box.append(h('button', { type: 'button', class: 'hold', 'aria-label': `${NAMES[t]}${x.cap ? `, ${x.cap}` : ''}. Change it`, onclick: () => on.pick(box) }, t === 'i' ? picEl(on.pic(x.id), x.cap) : divider(x.way), t === 'i' && x.cap && h('span', { class: 'cap' }, x.cap)));
  return box;
}
// The same, tiny and still, for the cards.
export function smallBlock({ t, x }, pic) {
  if (t === 'i') return h('span', { class: 'cover' }, picEl(pic?.(x.id), x.cap));
  if (t === 'r') return divider(x.way);
  return h('span', { class: `tinytable ${x.head ? 'head' : ''}`, vars: { n: Math.min(3, x.rows[0].length) } }, x.rows.slice(0, 4).flatMap(r => r.slice(0, 3).map(v => h('span', {}, v.slice(0, 40)))));
}
export function blockTools({ t, x }, cell, { group, plain, set, shape, shift, drop, done, redraw, isDrawing }) {
  const pick = (name, key, options) => group(name, options.map(([v, l]) => { const b = plain(l, () => set({ [key]: v })); b.setAttribute('aria-pressed', String(x[key] === v)); return b; }));
  const tint = (v, l) => { const b = plain('', () => set({ tint: v })); b.className = `blob ${v ? 'pen' + v : 'sheet-plain'}`; b.setAttribute('aria-label', l); b.title = l; b.setAttribute('aria-pressed', String(x.tint === v)); return b; };
  const last = group('This one', [t === 'i' && isDrawing(x.id) && plain('Draw on it', () => redraw(x.id)), plain('Move up', () => shift(-1)), plain('Move down', () => shift(1)), plain('Take it out', drop), plain('Done', done)]);
  if (t === 'r') return [pick('Divider', 'way', [['line', 'Line'], ['dots', 'Dots'], ['wave', 'Wave']]), last];
  if (t === 'i') return [pick('Size', 'size', [['small', 'Small'], ['half', 'Half'], ['full', 'Full']]), pick('Place', 'at', [['left', 'Left'], ['mid', 'Middle'], ['right', 'Right']]), pick('Frame', 'frame', [['round', 'Soft'], ['plain', 'None'], ['photo', 'Photo'], ['tape', 'Taped']]),
    group('Words under it', [h('input', { maxlength: 160, 'aria-label': 'Words under the picture', placeholder: 'Say something about it', value: x.cap, onchange: e => set({ cap: e.target.value.trim() }) })]), last];
  const head = plain('Top row as title', () => set({ head: !x.head })); head.setAttribute('aria-pressed', String(x.head));
  return [group(cell ? `Table, row ${cell.r + 1}, column ${cell.c + 1}` : 'Table', [plain('Add row', () => shape('row')), plain('Add column', () => shape('col')), x.rows.length > 1 && plain('Remove row', () => shape('norow')), x.rows[0].length > 1 && plain('Remove column', () => shape('nocol')), head]), group('Title colour', [tint('', 'Plain'), tint('A', 'Mango'), tint('B', 'Lychee'), tint('C', 'Matcha'), tint('D', 'Taro')]), last];
}
