// The notepad itself: a page you type on, with the tools above it. note-doc.js does the thinking; this keeps the screen, the cursor and
// undo in step with it. The same pad is kept between redraws of the app, so typing is never interrupted.
import { h, svg, toast, requestRender } from './core.js';
import * as doc from './note-doc.js';
import { blockEl, blockTools, smallBlock } from './note-blocks.js';

const Z = /\u200b/g;
const marks = f => [...f].map(m => 'k' + m).join(' ');
const drawLine = l => h('div', { class: 'ln', 'data-t': l.t, 'data-a': l.a }, l.s.length ? l.s.map(([x, f]) => (f ? h('span', { 'data-f': f, class: marks(f) }, x) : x)) : h('br'));
// A picture of a note that can't be typed in, for the cards.
export const lookClass = look => ['paper', ...Object.entries(look).map(([k, v]) => `${k}-${v}`)].join(' ');
// The first picture goes on top of the card, like a cover.
export function preview(text, pic, max = 9) {
  const d = doc.readNote(text), cover = pic && d.lines.find(l => doc.isBlock(l) && l.t === 'i' && pic(l.x.id)?.data), l = d.lines.filter((x, i) => x !== cover && x.t !== 'i' && (doc.isBlock(x) || doc.wordsOf(x).trim() || i > 0)).slice(0, max);
  return { look: d.look, cover: cover && smallBlock(cover, pic), body: l.map(x => (doc.isBlock(x) ? smallBlock(x, pic) : drawLine({ ...x, s: x.s.slice(0, 12).map(([w, f]) => [w.slice(0, 120), f]) }))), words: l.some(x => !doc.isBlock(x) && doc.wordsOf(x).trim()) };
}

const PATHS = {
  tickbox: 'M5 5h14v14H5zM8.500 12l2.500 2.500 4.500-5', pen: 'M4 20h16M7 15l8-10 4 3-8 9-5 1z', undo: 'M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2', redo: 'M15 7l4 4-4 4M19 11h-9a5 5 0 0 0 0 10h2',
  paper: 'M12 4a8 8 0 1 0 0 16c1.500 0 2-1 1.500-2-.6-1.300.2-2.500 1.700-2.500H17a3 3 0 0 0 3-3C20 7.500 16.500 4 12 4zM8 11h.1M11 7.800h.1M15 8.500h.1', add: 'M12 5v14M5 12h14',
  left: 'M5 7h14M5 12h8M5 17h11', mid: 'M5 7h14M8 12h8M6.500 17h11', right: 'M5 7h14M11 12h8M8 17h11',
};
const pic = id => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: PATHS[id] }));
const INKS = [['1', 'Persimmon'], ['2', 'Moss'], ['3', 'Plum'], ['4', 'Tea'], ['5', 'Rose'], ['6', 'Teal'], ['7', 'Honey'], ['8', 'Mist']], PENS = [['A', 'Mango'], ['B', 'Lychee'], ['C', 'Matcha'], ['D', 'Taro'], ['E', 'Peach'], ['F', 'Mint']];
const SIZES = [['x', 'Small'], ['y', 'Large'], ['z', 'Huge']], HANDS = [['r', 'Round', 'rounded'], ['e', 'Book', 'serif'], ['m', 'Typed', 'mono'], ['h', 'By hand', 'hand']];
const cap = x => x[0].toUpperCase() + x.slice(1), list = k => Object.fromEntries(doc.LOOKS[k].filter(Boolean).map(x => [x, cap(x)]));
const NAMES = {
  paper: ['Paper', { '': 'Plain', ...list('paper') }], lines: ['Lines', { '': 'None', ...list('lines') }], edge: ['Edge', { '': 'None', tape: 'Tape', stitch: 'Stitched', washi: 'Washi', frame: 'Framed', fold: 'Folded' }],
  font: ['Lettering', { '': 'App’s own', rounded: 'Round', serif: 'Book', mono: 'Typed', hand: 'By hand', script: 'Script', poster: 'Poster', news: 'Newspaper' }], size: ['Size', { small: 'S', '': 'M', large: 'L', huge: 'XL' }], gap: ['Spacing', { snug: 'Snug', '': 'Normal', airy: 'Airy' }],
  box: ['Its box', { '': 'Small', wide: 'Wide', tall: 'Tall', big: 'Big' }],
};

let now = null; // the pad in use
export function pad(key, text, opts) {
  if (now?.key !== key) now = make(key, text, opts);
  now.opts = opts; now.arrive();
  if (text !== now.text && !now.el.contains(document.activeElement)) now.load(text);
  now.title.hidden = !opts.title; if (opts.title && document.activeElement !== now.title) now.title.value = opts.title.value;
  now.page.setAttribute('aria-label', opts.label || 'Note'); now.page.dataset.hint = opts.hint || '';
  return now.el;
}
export const closePad = () => { now = null; };

function make(key, text, opts) {
  const me = { key, text: '', opts };
  let d = doc.readNote(''), last = { from: { l: 0, c: 0 }, to: { l: 0, c: 0 } }, past = [], ahead = [], stamp = 0, composing = false, panel = '', picked = null; // picked: the picture, table or divider being changed, { i, cell }
  const page = me.page = h('div', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' });
  // While you're writing here, redraws of the rest of the app wait.

  // ---------- between the screen and the note ----------
  const sheet = h('div', { class: 'paper' }), title = me.title = h('input', { class: 'notetitle', 'aria-label': 'Title', placeholder: 'Title', maxlength: 120, autocomplete: 'off', oninput: () => me.opts.title?.change(title.value), onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); choose({ l: 0, c: 0 }); } } });
  const draw = () => { sheet.className = lookClass(d.look); page.className = 'write'; page.replaceChildren(...d.lines.map(paint)); empty(); };
  const paint = l => (doc.isBlock(l) ? blockEl(l, hands) : drawLine(l)), blockAt = el => { const b = el?.closest?.('.bk'); return b && page.contains(b) ? [...page.childNodes].indexOf(b) : -1; };
  const empty = () => page.classList.toggle('empty', d.lines.length === 1 && d.lines[0].t === 'p' && !doc.isBlock(d.lines[0]) && !doc.wordsOf(d.lines[0]));
  function readPage() {
    const lines = []; let loose = null;
    const gather = (node, f, out) => { if (node.nodeType === 3) out.push([node.data.replace(Z, '').replace(/\n/g, ' '), f]); else if (node.nodeType === 1) for (const c of node.childNodes) gather(c, node.dataset.f ?? f, out); return out; };
    const block = (el, t) => { const inner = [...el.children].filter(c => c.tagName === 'DIV'); if (el.dataset.x) { const b = doc.block(el.dataset.t, JSON.parse(el.dataset.x)); if (b) lines.push(b); } else if (inner.length) { for (const c of el.childNodes) if (c.tagName === 'DIV') block(c, c.dataset.t || t); else if (c.textContent) lines.push(doc.line(t, gather(c, '', []))); } else lines.push(doc.line(t, gather(el, '', []), el.dataset.a || '')); };
    for (const n of page.childNodes) { if (n.tagName === 'DIV') { loose = null; block(n, doc.KINDS[n.dataset.t] || n.dataset.x ? n.dataset.t : 'p'); } else if (n.textContent) { if (!loose) lines.push(loose = doc.line()); loose.s.push(...gather(n, '', [])); } }
    return { look: d.look, lines: lines.length ? lines : [doc.line()] };
  }
  // Browsers sometimes leave their own markup behind, for example after joining two lines.
  const messy = () => [...page.childNodes].some(n => n.tagName !== 'DIV' || !n.dataset.t) || !page.lastChild || !!page.lastChild.dataset.x || !!page.querySelector('.ln div, .ln [style], .ln font, .ln b, .ln i, .ln u, .ln s, .ln strike, .ln span:not([data-f]), .ln span span');
  const lineOf = n => { while (n && n.parentNode !== page) n = n.parentNode; return n; };
  function place(node, offset) {
    if (node === page) { const i = Math.min(offset, page.childNodes.length - 1); return offset > i ? { l: Math.max(0, i), c: doc.wordsOf(d.lines[i] || doc.line()).length } : { l: Math.max(0, i), c: 0 }; }
    const el = lineOf(node); if (!el) return null;
    if (el.dataset.x) return { l: [...page.childNodes].indexOf(el), c: 0 };
    const r = document.createRange(); r.setStart(el, 0); r.setEnd(node, offset);
    return { l: [...page.childNodes].indexOf(el), c: r.toString().replace(Z, '').length };
  }
  function where() {
    const s = getSelection();
    if (!s.rangeCount || !page.contains(s.anchorNode) || !page.contains(s.focusNode)) return last;
    const a = place(s.anchorNode, s.anchorOffset), b = place(s.focusNode, s.focusOffset); if (!a || !b) return last;
    const [from, to] = doc.order(a, b); return last = { from, to };
  }
  function spot({ l, c }) {
    const el = page.childNodes[Math.min(l, page.childNodes.length - 1)], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, left = c, end = null;
    while ((n = walk.nextNode())) { if (left <= n.data.length) return [n, left]; left -= n.data.length; end = n; }
    return end ? [end, end.data.length] : [el, 0];
  }
  // The cursor can't stand in a picture, so it goes to the next line with words.
  const onWords = at => { let { l, c } = at; while (d.lines[l] && doc.isBlock(d.lines[l])) { l++; c = 0; } return { l: Math.min(l, d.lines.length - 1), c }; };
  function choose(from, to = from) { from = onWords(from); to = onWords(to); last = { from, to }; if (document.activeElement !== page) page.focus({ preventScroll: true }); getSelection().setBaseAndExtent(...spot(from), ...spot(to)); }
  const seen = at => { const el = page.childNodes[at.l]?.getBoundingClientRect(), low = (window.visualViewport?.height || innerHeight) - 90; if (el && el.bottom > low) scrollBy(0, el.bottom - low + 40); };

  // ---------- changing it ----------
  function remember(before, sel, fresh) { const t = Date.now(); if (fresh || t - stamp > 900 || !past.length) { past.push({ d: before, sel }); if (past.length > 200) past.shift(); } stamp = fresh ? 0 : t; ahead = []; }
  function tell() { me.text = doc.writeNote(d); empty(); show(); me.opts.change?.(me.text); }
  function apply(next, from, to) { const sel = where(); if (next === d) return; if (doc.writeNote(next).length > (me.opts.max || 60000)) return toast('This note is full. Start another one for the rest.'); remember(d, sel, true); d = next; draw(); choose(from, to); tell(); }
  function step(back) { const a = back ? past : ahead, b = back ? ahead : past, x = a.pop(); if (!x) return; b.push({ d, sel: where() }); d = x.d; stamp = 0; picked = null; if (panel === 'block') panel = ''; draw(); choose(x.sel.from, x.sel.to); fill(); tell(); }
  function mark(m) {
    const { from, to } = where();
    if (from.l === to.l && doc.isBlock(d.lines[from.l])) return;
    if (from.l !== to.l || from.c !== to.c) return apply(doc.mark(d, from, to, m), from, to);
    // Nothing chosen: what you type next gets the mark. An invisible letter holds its place until then.
    const f = doc.toggleMark(pending() ?? doc.marksAt(d, from, to), m), l = d.lines[from.l], el = page.childNodes[from.l]; let at = 0, done = false; const kids = [], holder = h('span', { 'data-f': f, class: marks(f) }, '\u200b');
    for (const [x, g] of l.s) { const cut = from.c - at; if (!done && cut <= x.length) { kids.push([x.slice(0, cut), g], null, [x.slice(cut), g]); done = true; } else kids.push([x, g]); at += x.length; }
    if (!done) kids.push(null);
    el.replaceChildren(...kids.filter(k => !k || k[0]).map(k => (!k ? holder : k[1] ? h('span', { 'data-f': k[1], class: marks(k[1]) }, k[0]) : document.createTextNode(k[0]))));
    page.focus({ preventScroll: true }); getSelection().collapse(holder.firstChild, 1); show();
  }
  const pending = () => { const s = getSelection(), p = s.isCollapsed && page.contains(s.anchorNode) && s.anchorNode.parentElement; return p && p.dataset.f !== undefined && p.textContent.replace(Z, '') === '' ? p.dataset.f : undefined; };
  const kind = t => { const { from, to } = where(); apply(doc.setKind(d, from.l, to.l, t), from, to); };
  // Back to plain writing: what's chosen, or the whole line the cursor is on.
  function normal() {
    const { from, to } = where(), none = from.l === to.l && from.c === to.c, loose = pending() !== undefined, a = none ? { l: from.l, c: 0 } : from, b = none ? { l: from.l, c: Infinity } : to;
    const next = doc.plainMarks(doc.align(doc.setKind(d, from.l, to.l, 'p'), from.l, to.l, ''), a, b);
    if (next !== d) return apply(next, from, to); if (loose) { draw(); choose(from, to); show(); }
  }
  function bare() { const { box } = d.look; remember(d, where(), true); d = { ...d, look: box ? { box } : {} }; sheet.className = lookClass(d.look); tell(); }
  const look = (k, v) => { const sel = where(); remember(d, sel, true); d = { ...d, look: { ...d.look, [k]: v } }; if (!v) delete d.look[k]; sheet.className = lookClass(d.look); tell(); };
  const align = way => { const { from, to } = where(); apply(doc.align(d, from.l, to.l, way), from, to); };
  // ---------- pictures, tables and dividers ----------
  // Typing in a table keeps what's on screen and only updates the note behind it.
  const hands = {
    pic: id => me.opts.pics?.get(id),
    pick(el, cell) { const i = blockAt(el); if (i < 0) return; picked = { i, cell }; panel = 'block'; fill(); show(); },
    cell(el, r, c, v) { const i = blockAt(el), l = d.lines[i]; if (!l || l.t !== 't') return; const before = d, rows = l.x.rows.map((row, a) => row.map((x, b) => (a === r && b === c ? v : x))); remember(before, last, false); d = doc.change(d, i, { rows }); el.closest('.bk').dataset.x = JSON.stringify(d.lines[i].x); tell(); },
    more(el, r, c) { const i = blockAt(el), x = d.lines[i].x; if (x.rows[r + 1]) return hands.into(i, r + 1, c); alter(i, doc.reshape(x, 'row', { r, c }), { r: r + 1, c }); },
    into(i, r, c) { page.childNodes[i]?.querySelector(`[data-cell="${r}:${c}"]`)?.focus(); },
    undo: back => step(back),
  };
  function alter(i, x, cell) { const next = doc.change(d, i, x); if (doc.writeNote(next).length > (me.opts.max || 60000)) return toast('This note is full. Start another one for the rest.'); remember(d, last, true); d = next; page.childNodes[i].replaceWith(blockEl(d.lines[i], hands)); picked = { i, cell }; if (cell) hands.into(i, Math.min(cell.r, d.lines[i].x.rows.length - 1), Math.min(cell.c, d.lines[i].x.rows[0].length - 1)); fill(); tell(); }
  function shift(by) { const i = picked.i, next = doc.move(d, i, by); if (next === d) return; remember(d, last, true); d = next; draw(); picked = { i: i + by }; fill(); tell(); page.childNodes[i + by]?.scrollIntoView({ block: 'nearest' }); }
  const takeOut = () => { const i = picked.i; picked = null; panel = ''; apply(doc.drop(d, i), { l: Math.max(0, i - 1), c: 0 }); fill(); };
  function put(b) { if (!b) return; const r = doc.putBlock(d, last.from, b); if (panel === 'add') panel = ''; apply(r.d, r.at); fill(); if (b.t === 't') setTimeout(() => hands.into(r.i, 0, 0), 30); else seen(r.at); }
  const addPic = id => id && put(doc.block('i', { id }));
  async function addFiles(files) { for (const f of [...files].filter(f => f.type.startsWith('image/')).slice(0, 10)) { const id = await me.opts.pics?.photo(f); if (now !== me) return; if (id) addPic(id); } }

  function tickAt(i) { const sel = where(); remember(d, sel, true); d = doc.tick(d, i); page.childNodes[i].dataset.t = d.lines[i].t; navigator.vibrate?.(10); tell(); }

  const inBlock = e => !!e.target.closest?.('.bk');
  page.addEventListener('beforeinput', e => {
    if (inBlock(e)) return;
    const t = e.inputType, { from, to } = where();
    const own = (r, ...rest) => { if (!r) return; e.preventDefault(); apply(r.d, r.at, ...rest); seen(r.at); };
    if (t === 'insertParagraph' || t === 'insertLineBreak') return own(doc.enter(d, from, to));
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); return step(t === 'historyUndo'); }
    const m = { formatBold: 'b', formatItalic: 'i', formatUnderline: 'u', formatStrikeThrough: 's' }[t]; if (m) { e.preventDefault(); return mark(m); }
    if (t.startsWith('format')) return e.preventDefault();
    if (t === 'insertFromPaste' || t === 'insertFromDrop') return e.preventDefault();
    const none = from.l === to.l && from.c === to.c;
    if (t.startsWith('delete') && !none && from.l !== to.l) return own(doc.insert(d, from, to, [doc.line()]));
    if (t === 'deleteContentForward' && none && doc.isBlock(d.lines[from.l + 1]) && from.c === doc.wordsOf(d.lines[from.l]).length) return own({ d: doc.drop(d, from.l + 1), at: from });
    if (t === 'deleteContentBackward' && none && pending() === undefined) return own(doc.back(d, from));
    // Typing over several chosen lines: clear them ourselves, then let the letter arrive as usual.
    if (t === 'insertText' && from.l !== to.l && !composing) { const r = doc.insert(d, from, to, [doc.line('p', [[e.data || '', '']])]); return own(r); }
    if (t.startsWith('insert') && me.text.length > (me.opts.max || 60000)) { e.preventDefault(); toast('This note is full. Start another one for the rest.'); }
  });
  function typed(e) {
    const before = d, sel = last; d = readPage(); const at = where().from;
    if (JSON.stringify(before.lines) !== JSON.stringify(d.lines)) remember(before, sel, false);
    const r = e?.data === ' ' && doc.shortcut(d, at);
    if (r) { remember(d, last, true); d = r.d; draw(); choose(r.at); } else if (messy()) { draw(); choose(at); }
    tell();
  }
  page.addEventListener('input', e => { if (inBlock(e)) return; if (panel) open(''); if (!composing && !e.isComposing) typed(e); else empty(); });
  page.addEventListener('compositionstart', e => { if (inBlock(e)) return; composing = true; page.classList.remove('empty'); });
  page.addEventListener('compositionend', e => { if (inBlock(e)) return; composing = false; typed(); });
  page.addEventListener('paste', e => { if (inBlock(e)) return; e.preventDefault(); if (me.opts.pics && e.clipboardData.files.length) return void addFiles(e.clipboardData.files); const text = e.clipboardData.getData('text/plain'); if (!text) return; const { from, to } = where(), r = doc.insert(d, from, to, doc.fromText(text)); apply(r.d, r.at); seen(r.at); });
  page.addEventListener('copy', e => { if (inBlock(e)) return; const s = getSelection().toString().replace(Z, ''); if (s) { e.preventDefault(); e.clipboardData.setData('text/plain', s); } });
  page.addEventListener('dragstart', e => e.preventDefault()); page.addEventListener('drop', e => { e.preventDefault(); if (me.opts.pics && e.dataTransfer?.files.length) addFiles(e.dataTransfer.files); });
  page.addEventListener('keydown', e => {
    if (inBlock(e)) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.key === 'Escape' && panel) { open(''); return; }
    if (c && k === 'z') { e.preventDefault(); step(!e.shiftKey); } else if (c && k === 'y') { e.preventDefault(); step(false); }
    else if (c && e.key === 'Enter') { e.preventDefault(); const i = where().from.l; if ('kx'.includes(d.lines[i].t)) tickAt(i); else kind('k'); } else if (c && e.shiftKey && k === 'x') { e.preventDefault(); mark('s'); }
  });
  // The box itself is at the start of the line. Tapping it ticks, without bringing up the keyboard.
  const boxed = e => { const el = e.target.closest?.('.ln'), r = el && 'kx'.includes(el.dataset.t) && el.getBoundingClientRect(); return r && e.clientX - r.left < 34 ? [...page.childNodes].indexOf(el) : -1; };
  page.addEventListener('mousedown', e => { if (boxed(e) >= 0) e.preventDefault(); });
  page.addEventListener('click', e => { const i = boxed(e); if (i >= 0) { e.preventDefault(); tickAt(i); } if (panel && panel !== 'block' && getSelection().isCollapsed) open(''); });


  // ---------- the tools ----------
  const stay = e => e.preventDefault(); // pressing a tool must not take the cursor away
  const tool = (name, face, run, more = {}) => h('button', { type: 'button', 'aria-label': name, title: name, onmousedown: stay, onclick: run, ...more }, face);
  const B = {
    k: tool('Tick boxes', pic('tickbox'), () => kind('k')), b: tool('Bold', h('b', {}, 'B'), () => mark('b')), i: tool('Italic', h('i', {}, 'I'), () => mark('i')), A: tool('Highlight', pic('pen'), () => mark([...flags()].find(m => 'ABCDEF'.includes(m)) || 'A')),
    add: tool('Add a picture, drawing or table', pic('add'), () => open('add'), { class: 'plus' }), words: tool('Headings, lettering and colours', 'Aa', () => open('words')), paper: tool('Paper and lettering', pic('paper'), () => open('paper')), undo: tool('Undo', pic('undo'), () => step(true)), redo: tool('Redo', pic('redo'), () => step(false)),
  };
  const drawer = h('div', { class: 'drawer', hidden: true }), flags = () => pending() ?? doc.marksAt(d, last.from, last.to);
  const group = (name, kids) => h('div', { class: 'toolset', role: 'group', 'aria-label': name }, h('div', { class: 'chips' }, kids));
  function open(name) { panel = panel === name ? '' : name; if (panel !== 'block') picked = null; fill(); show(); }
  const press = (label, k, v, run, cls) => h('button', { type: 'button', class: cls, 'data-is': `${k}:${v}`, 'aria-label': cls ? label : null, title: cls ? label : null, onmousedown: stay, onclick: run }, cls && !cls.startsWith('font-') ? '' : label);
  const way = (label, v, p) => h('button', { type: 'button', class: 'pic', 'data-is': `a:${v}`, 'aria-label': label, title: label, onmousedown: stay, onclick: () => align(v) }, pic(p));
  const plain = (label, run) => h('button', { type: 'button', onmousedown: stay, onclick: run }, label);
  const PANELS = {
    add: () => [group('Put in', [me.opts.pics && plain('Picture', () => { const i = h('input', { type: 'file', accept: 'image/*', multiple: true }); i.addEventListener('change', () => addFiles(i.files)); i.click(); }), me.opts.pics && plain('Drawing', async () => addPic(await me.opts.pics.draw())), plain('Table', () => put(doc.newTable())), plain('Line', () => put(doc.block('r', { way: 'line' }))), plain('Dots', () => put(doc.block('r', { way: 'dots' }))), plain('Wave', () => put(doc.block('r', { way: 'wave' })))]),
      me.opts.pics?.mine().length > 0 && group('From your own drawings', me.opts.pics.mine().map(x => h('button', { type: 'button', class: 'mine', 'aria-label': x.name, title: x.name, onmousedown: stay, onclick: () => addPic(me.opts.pics.copy(x)) }, x.face())))],
    words: () => [group('Style', [...Object.entries(doc.KINDS).filter(([t]) => !'pkx'.includes(t)).map(([t, l]) => press(l, 't', t, () => kind(t))), way('To the left', '', 'left'), way('In the middle', 'c', 'mid'), way('To the right', 'r', 'right')]),
      group('Letters', [...SIZES.map(([m, l]) => press(l, 'f', m, () => mark(m))), ...HANDS.map(([m, l, f]) => press(l, 'f', m, () => mark(m), 'font-' + f)), press('Underline', 'f', 'u', () => mark('u')), press('Struck', 'f', 's', () => mark('s'))]),
      group('Ink', INKS.map(([m, l]) => press(l, 'f', m, () => mark(m), `blob ink${m}`))), group('Highlighter', PENS.map(([m, l]) => press(l, 'f', m, () => mark(m), `blob pen${m}`))),
      me.opts.plan && group('Plan it', [h('span', { class: 'meta' }, 'Put this line on'), h('input', { type: 'date', 'aria-label': 'Day for the plan', value: me.opts.day || '', onchange: e => { const l = d.lines[last.from.l]; if (e.target.value) me.opts.plan(doc.wordsOf(l || doc.line()).trim(), e.target.value); } })])],
    paper: () => Object.entries(NAMES).filter(([k]) => k !== 'box' || me.opts.pics).map(([k, [name, o]]) => group(name, Object.entries(o).map(([v, l]) => press(l, k, v, () => look(k, v), k === 'paper' ? `blob sheet-${v || 'plain'}` : k === 'font' && v ? `font-${v}` : undefined)))),
    block: () => (picked && d.lines[picked.i] && doc.isBlock(d.lines[picked.i]) ? blockTools(d.lines[picked.i], picked.cell, { group, plain, set: x => alter(picked.i, x, picked.cell), shape: what => alter(picked.i, doc.reshape(d.lines[picked.i].x, what, picked.cell), picked.cell), shift, redraw: async id => { const i = picked.i, got = await me.opts.pics.draw(id); if (got && got !== id) alter(i, { id: got }); else if (got) page.childNodes[i]?.replaceWith(blockEl(d.lines[i], hands)); }, isDrawing: id => me.opts.pics?.get(id)?.strokes }) : []),
  };
  // One slim strip, whatever the tool: a tab for each kind of choice, a way back to plain, and one line of choices to slide along.
  const tabs = {}, BACK = { words: ['Normal', 'Back to plain text', normal], paper: ['Plain', 'Back to a plain page', bare], block: ['Take it out', 'Take it out of the note', takeOut] };
  function fill() {
    const sets = (PANELS[panel]?.() || []).flat().filter(Boolean), names = sets.map(s => s.getAttribute('aria-label')), short = n => n.split(',')[0], at = Math.max(0, names.map(short).indexOf(tabs[panel])), one = sets[at], old = drawer.querySelector('.toolset'), along = old && one && old.dataset.of === panel + short(names[at]) ? old.scrollLeft : 0, side = drawer.querySelector('.tabs')?.scrollLeft || 0;
    drawer.hidden = !one; drawer.replaceChildren(); if (one) {
      one.dataset.of = panel + short(names[at]); const back = BACK[panel];
      drawer.append(h('div', { class: 'drawertop' }, h('div', { class: 'tabs', role: 'group', 'aria-label': 'Kind of choice' }, names.map((n, i) => h('button', { type: 'button', 'aria-pressed': String(i === at), onmousedown: stay, onclick: () => { tabs[panel] = short(n); fill(); show(); } }, short(n)))),
        back && h('button', { type: 'button', class: 'backto', title: back[1], onmousedown: stay, onclick: back[2] }, back[0]), h('button', { type: 'button', class: 'shut', 'aria-label': 'Close these tools', title: 'Close', onmousedown: stay, onclick: () => open('') }, '×')), one);
      one.scrollLeft = along; drawer.querySelector('.tabs').scrollLeft = side;
    }
    page.childNodes.forEach((el, i) => el.classList?.toggle('picked', picked?.i === i));
  }
  function show() {
    const f = flags(), l = d.lines[last.from.l], t = l?.t, set = (b, on) => b.setAttribute('aria-pressed', String(!!on));
    for (const m of 'bi') set(B[m], f.includes(m)); set(B.A, /[A-F]/.test(f)); set(B.k, t && 'kx'.includes(t)); for (const x of ['add', 'words', 'paper']) B[x].setAttribute('aria-expanded', String(panel === x));
    B.undo.disabled = !past.length; B.redo.disabled = !ahead.length;
    for (const b of drawer.querySelectorAll('[data-is]')) { const [k, v] = b.dataset.is.split(':'); set(b, k === 't' ? t === v : k === 'a' ? (l?.a || '') === v : k === 'f' ? f.includes(v) : (d.look[k] || '') === v); }
  }
  me.moved = () => { if (document.activeElement !== page) return; where(); if (panel === 'block' && !doc.isBlock(d.lines[last.from.l])) { panel = ''; picked = null; fill(); } show(); };
  // Pictures that were still on their way from another device.
  me.arrive = () => { for (const el of page.querySelectorAll('.bk:has(.missing)')) { const i = blockAt(el), l = d.lines[i]; if (l && hands.pic(l.x.id)?.data) el.replaceWith(blockEl(l, hands)); } };
  me.load = v => { me.text = v; d = doc.readNote(v); past = []; ahead = []; stamp = 0; last = { from: { l: 0, c: 0 }, to: { l: 0, c: 0 } }; draw(); show(); };
  me.el = h('div', { class: 'pad' }, h('div', { class: 'tools' }, h('div', { class: 'toolrow', role: 'toolbar', 'aria-label': 'Writing tools' }, B.add, B.k, B.words, B.b, B.i, B.A, B.paper, h('span', { class: 'gap' }), B.undo, B.redo), drawer), sheet);
  sheet.append(title, page);
  // While you're writing in here, redraws of the rest of the app wait.
  me.el._hold = () => me.opts.stay?.() ?? false;
  me.el.addEventListener('focusout', e => { if (me.el.contains(e.relatedTarget)) return; me.opts.leave?.(); setTimeout(requestRender, 0); });
  me.load(text);
  return me;
}
document.addEventListener('selectionchange', () => now?.moved());
// Some browsers leave the cursor in the note when you press a button elsewhere. Anything outside the pad ends writing first.
document.addEventListener('click', e => { if (now && now.el.contains(document.activeElement) && !now.el.contains(e.target)) document.activeElement.blur(); }, true);
