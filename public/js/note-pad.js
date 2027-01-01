// The notepad itself: a page you type on, with the tools above it. note-doc.js does the thinking; this keeps the screen, the cursor and
// undo in step with it. The same pad is kept between redraws of the app, so typing is never interrupted.
import { h, svg, toast, requestRender } from './core.js';
import * as doc from './note-doc.js';

const Z = /\u200b/g;
const shape = { class: 'ln' };
const drawLine = l => h('div', { ...shape, 'data-t': l.t }, l.s.length ? l.s.map(([x, f]) => (f ? h('span', { 'data-f': f, class: [...f].map(m => 'k' + m).join(' ') }, x) : x)) : h('br'));
// A picture of a note that can't be typed in, for the cards.
export const lookClass = look => ['paper', ...Object.entries(look).map(([k, v]) => `${k}-${v}`)].join(' ');
export function preview(text, max = 7) { const d = doc.readNote(text), l = d.lines.filter((x, i) => doc.wordsOf(x).trim() || i > 0).slice(0, max); return { look: d.look, body: l.map(x => drawLine({ ...x, s: [[doc.wordsOf(x).slice(0, 120), '']].filter(p => p[0]) })) }; }

const PATHS = {
  tickbox: 'M5 5h14v14H5zM8.500 12l2.500 2.500 4.500-5', pen: 'M4 20h16M7 15l8-10 4 3-8 9-5 1z', undo: 'M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2', redo: 'M15 7l4 4-4 4M19 11h-9a5 5 0 0 0 0 10h2',
  paper: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h6',
};
const pic = id => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: PATHS[id] }));
const INKS = [['1', 'Persimmon'], ['2', 'Moss'], ['3', 'Plum'], ['4', 'Tea']], PENS = [['A', 'Mango'], ['B', 'Lychee'], ['C', 'Matcha'], ['D', 'Taro']];
const NAMES = {
  font: ['Lettering', { '': 'App’s own', rounded: 'Round', serif: 'Book', mono: 'Typed', hand: 'By hand' }], size: ['Size', { small: 'S', '': 'M', large: 'L', huge: 'XL' }],
  paper: ['Paper', { '': 'Plain', cream: 'Cream', lychee: 'Lychee', matcha: 'Matcha', mango: 'Mango', taro: 'Taro', night: 'Night' }], lines: ['Lines', { '': 'None', ruled: 'Ruled', squares: 'Squares', dots: 'Dots' }],
};

let now = null; // the pad in use
export function pad(key, text, opts) {
  if (now?.key !== key) now = make(key, text);
  now.opts = opts;
  if (text !== now.text && document.activeElement !== now.page) now.load(text);
  now.page.setAttribute('aria-label', opts.label || 'Note'); now.page.dataset.hint = opts.hint || '';
  return now.el;
}
export const closePad = () => { now = null; };

function make(key, text) {
  const me = { key, text: '', opts: {} };
  let d = doc.readNote(''), last = { from: { l: 0, c: 0 }, to: { l: 0, c: 0 } }, past = [], ahead = [], stamp = 0, composing = false, panel = '';
  const page = me.page = h('div', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' });
  // While you're writing here, redraws of the rest of the app wait.
  page._hold = () => me.opts.stay?.() ?? false;

  // ---------- between the screen and the note ----------
  const draw = () => { page.className = lookClass(d.look); page.replaceChildren(...d.lines.map(drawLine)); empty(); };
  const empty = () => page.classList.toggle('empty', d.lines.length === 1 && d.lines[0].t === 'p' && !doc.wordsOf(d.lines[0]));
  function readPage() {
    const lines = []; let loose = null;
    const gather = (node, f, out) => { if (node.nodeType === 3) out.push([node.data.replace(Z, '').replace(/\n/g, ' '), f]); else if (node.nodeType === 1) for (const c of node.childNodes) gather(c, node.dataset.f ?? f, out); return out; };
    const block = (el, t) => { const inner = [...el.children].filter(c => c.tagName === 'DIV'); if (inner.length) { for (const c of el.childNodes) if (c.tagName === 'DIV') block(c, c.dataset.t || t); else if (c.textContent) lines.push(doc.line(t, gather(c, '', []))); } else lines.push(doc.line(t, gather(el, '', []))); };
    for (const n of page.childNodes) { if (n.tagName === 'DIV') { loose = null; block(n, doc.KINDS[n.dataset.t] ? n.dataset.t : 'p'); } else if (n.textContent) { if (!loose) lines.push(loose = doc.line()); loose.s.push(...gather(n, '', [])); } }
    return { look: d.look, lines: lines.length ? lines : [doc.line()] };
  }
  // Browsers sometimes leave their own markup behind, for example after joining two lines.
  const messy = () => [...page.childNodes].some(n => n.tagName !== 'DIV' || !n.dataset.t) || !!page.querySelector('div div, [style], font, b, i, u, s, strike, span:not([data-f]), span span');
  const lineOf = n => { while (n && n.parentNode !== page) n = n.parentNode; return n; };
  function place(node, offset) {
    if (node === page) { const i = Math.min(offset, page.childNodes.length - 1); return offset > i ? { l: Math.max(0, i), c: doc.wordsOf(d.lines[i] || doc.line()).length } : { l: Math.max(0, i), c: 0 }; }
    const el = lineOf(node); if (!el) return null;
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
  function choose(from, to = from) { last = { from, to }; if (document.activeElement !== page) page.focus({ preventScroll: true }); getSelection().setBaseAndExtent(...spot(from), ...spot(to)); }
  const seen = at => { const el = page.childNodes[at.l]?.getBoundingClientRect(), low = (window.visualViewport?.height || innerHeight) - 90; if (el && el.bottom > low) scrollBy(0, el.bottom - low + 40); };

  // ---------- changing it ----------
  function remember(before, sel, fresh) { const t = Date.now(); if (fresh || t - stamp > 900 || !past.length) { past.push({ d: before, sel }); if (past.length > 200) past.shift(); } stamp = fresh ? 0 : t; ahead = []; }
  function tell() { me.text = doc.writeNote(d); empty(); show(); me.opts.change?.(me.text); }
  function apply(next, from, to) { const sel = where(); if (next === d) return; if (doc.writeNote(next).length > (me.opts.max || 60000)) return toast('This note is full. Start another one for the rest.'); remember(d, sel, true); d = next; draw(); choose(from, to); tell(); }
  function step(back) { const a = back ? past : ahead, b = back ? ahead : past, x = a.pop(); if (!x) return; b.push({ d, sel: where() }); d = x.d; stamp = 0; draw(); choose(x.sel.from, x.sel.to); tell(); }
  function mark(m) {
    const { from, to } = where();
    if (from.l !== to.l || from.c !== to.c) return apply(doc.mark(d, from, to, m), from, to);
    // Nothing chosen: what you type next gets the mark. An invisible letter holds its place until then.
    const f = doc.toggleMark(pending() ?? doc.marksAt(d, from, to), m), l = d.lines[from.l], el = page.childNodes[from.l]; let at = 0, done = false; const kids = [], holder = h('span', { 'data-f': f, class: [...f].map(x => 'k' + x).join(' ') }, '\u200b');
    for (const [x, g] of l.s) { const cut = from.c - at; if (!done && cut <= x.length) { kids.push([x.slice(0, cut), g], null, [x.slice(cut), g]); done = true; } else kids.push([x, g]); at += x.length; }
    if (!done) kids.push(null);
    el.replaceChildren(...kids.filter(k => !k || k[0]).map(k => (!k ? holder : k[1] ? h('span', { 'data-f': k[1], class: [...k[1]].map(x => 'k' + x).join(' ') }, k[0]) : document.createTextNode(k[0]))));
    page.focus({ preventScroll: true }); getSelection().collapse(holder.firstChild, 1); show();
  }
  const pending = () => { const s = getSelection(), p = s.isCollapsed && page.contains(s.anchorNode) && s.anchorNode.parentElement; return p && p.dataset.f !== undefined && p.textContent.replace(Z, '') === '' ? p.dataset.f : undefined; };
  const kind = t => { const { from, to } = where(); apply(doc.setKind(d, from.l, to.l, t), from, to); };
  const look = (k, v) => { const sel = where(); remember(d, sel, true); d = { ...d, look: { ...d.look, [k]: v } }; if (!v) delete d.look[k]; page.className = lookClass(d.look); tell(); };
  function tickAt(i) { const sel = where(); remember(d, sel, true); d = doc.tick(d, i); page.childNodes[i].dataset.t = d.lines[i].t; navigator.vibrate?.(10); tell(); }

  page.addEventListener('beforeinput', e => {
    const t = e.inputType, { from, to } = where();
    const own = (r, ...rest) => { if (!r) return; e.preventDefault(); apply(r.d, r.at, ...rest); seen(r.at); };
    if (t === 'insertParagraph' || t === 'insertLineBreak') return own(doc.enter(d, from, to));
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); return step(t === 'historyUndo'); }
    const m = { formatBold: 'b', formatItalic: 'i', formatUnderline: 'u', formatStrikeThrough: 's' }[t]; if (m) { e.preventDefault(); return mark(m); }
    if (t.startsWith('format')) return e.preventDefault();
    if (t === 'insertFromPaste' || t === 'insertFromDrop') return e.preventDefault();
    const none = from.l === to.l && from.c === to.c;
    if (t.startsWith('delete') && !none && from.l !== to.l) return own(doc.insert(d, from, to, [doc.line()]));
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
  page.addEventListener('input', e => { if (!composing && !e.isComposing) typed(e); else empty(); });
  page.addEventListener('compositionstart', () => { composing = true; page.classList.remove('empty'); });
  page.addEventListener('compositionend', () => { composing = false; typed(); });
  page.addEventListener('paste', e => { e.preventDefault(); const text = e.clipboardData.getData('text/plain'); if (!text) return; const { from, to } = where(), r = doc.insert(d, from, to, doc.fromText(text)); apply(r.d, r.at); seen(r.at); });
  page.addEventListener('copy', e => { const s = getSelection().toString().replace(Z, ''); if (s) { e.preventDefault(); e.clipboardData.setData('text/plain', s); } });
  page.addEventListener('dragstart', e => e.preventDefault()); page.addEventListener('drop', e => e.preventDefault());
  page.addEventListener('keydown', e => {
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === 'z') { e.preventDefault(); step(!e.shiftKey); } else if (c && k === 'y') { e.preventDefault(); step(false); }
    else if (c && e.key === 'Enter') { e.preventDefault(); const i = where().from.l; if ('kx'.includes(d.lines[i].t)) tickAt(i); else kind('k'); } else if (c && e.shiftKey && k === 'x') { e.preventDefault(); mark('s'); }
  });
  // The box itself is at the start of the line. Tapping it ticks, without bringing up the keyboard.
  const boxed = e => { const el = e.target.closest?.('.ln'), r = el && 'kx'.includes(el.dataset.t) && el.getBoundingClientRect(); return r && e.clientX - r.left < 34 ? [...page.childNodes].indexOf(el) : -1; };
  page.addEventListener('mousedown', e => { if (boxed(e) >= 0) e.preventDefault(); });
  page.addEventListener('click', e => { const i = boxed(e); if (i >= 0) { e.preventDefault(); tickAt(i); } });
  page.addEventListener('blur', () => { me.opts.leave?.(); setTimeout(requestRender, 0); });

  // ---------- the tools ----------
  const stay = e => e.preventDefault(); // pressing a tool must not take the cursor away
  const tool = (name, face, run, more = {}) => h('button', { type: 'button', 'aria-label': name, title: name, onmousedown: stay, onclick: run, ...more }, face);
  const B = {
    k: tool('Tick boxes', pic('tickbox'), () => kind('k')), b: tool('Bold', h('b', {}, 'B'), () => mark('b')), i: tool('Italic', h('i', {}, 'I'), () => mark('i')), s: tool('Strike through', h('s', {}, 'S'), () => mark('s')), A: tool('Highlight', pic('pen'), () => mark([...flags()].find(m => 'ABCD'.includes(m)) || 'A')),
    words: tool('Headings, lists and colours', 'Aa', () => open('words')), paper: tool('Lettering and paper', pic('paper'), () => open('paper')), undo: tool('Undo', pic('undo'), () => step(true)), redo: tool('Redo', pic('redo'), () => step(false)),
  };
  const drawer = h('div', { class: 'drawer', hidden: true }), flags = () => pending() ?? doc.marksAt(d, last.from, last.to);
  const group = (name, kids) => h('div', { class: 'toolset', role: 'group', 'aria-label': name }, h('span', { class: 'meta' }, name), h('div', { class: 'chips' }, kids));
  function open(name) { panel = panel === name ? '' : name; fill(); show(); }
  function fill() {
    drawer.hidden = !panel;
    const press = (label, k, v, run, cls) => h('button', { type: 'button', class: cls, 'data-is': `${k}:${v}`, 'aria-label': cls ? label : null, title: cls ? label : null, onmousedown: stay, onclick: run }, cls ? '' : label);
    drawer.replaceChildren(...(panel === 'words' ? [group('Line', Object.entries(doc.KINDS).filter(([t]) => !'pkx'.includes(t)).map(([t, l]) => press(l, 't', t, () => kind(t)))), group('Ink', [...INKS.map(([m, l]) => press(l, 'f', m, () => mark(m), `blob ink${m}`)), press('Underline', 'f', 'u', () => mark('u'))]), group('Highlighter', [...PENS.map(([m, l]) => press(l, 'f', m, () => mark(m), `blob pen${m}`)), h('button', { type: 'button', onmousedown: stay, onclick: () => { const { from, to } = where(); apply(doc.plainMarks(d, from, to), from, to); } }, 'Clear styling')])]
      : panel === 'paper' ? Object.entries(NAMES).map(([k, [name, o]]) => group(name, Object.entries(o).map(([v, l]) => press(l, k, v, () => look(k, v), k === 'paper' ? `blob sheet-${v || 'plain'}` : undefined)))) : []));
  }
  function show() {
    const f = flags(), t = d.lines[last.from.l]?.t, set = (b, on) => b.setAttribute('aria-pressed', String(!!on));
    for (const m of 'bis') set(B[m], f.includes(m)); set(B.A, /[ABCD]/.test(f)); set(B.k, t && 'kx'.includes(t)); B.words.setAttribute('aria-expanded', String(panel === 'words')); B.paper.setAttribute('aria-expanded', String(panel === 'paper'));
    B.undo.disabled = !past.length; B.redo.disabled = !ahead.length;
    for (const b of drawer.querySelectorAll('[data-is]')) { const [k, v] = b.dataset.is.split(':'); set(b, k === 't' ? t === v : k === 'f' ? f.includes(v) : (d.look[k] || '') === v); }
  }
  me.moved = () => { if (document.activeElement === page) { where(); show(); } };
  me.load = v => { me.text = v; d = doc.readNote(v); past = []; ahead = []; stamp = 0; last = { from: { l: 0, c: 0 }, to: { l: 0, c: 0 } }; draw(); show(); };
  me.el = h('div', { class: 'pad' }, h('div', { class: 'tools' }, h('div', { class: 'toolrow', role: 'toolbar', 'aria-label': 'Writing tools' }, B.k, B.b, B.i, B.s, B.A, B.words, B.paper, h('span', { class: 'gap' }), B.undo, B.redo), drawer), page);
  me.load(text);
  return me;
}
document.addEventListener('selectionchange', () => now?.moved());
// Some browsers leave the cursor in the note when you press a button elsewhere. Anything outside the pad ends writing first.
document.addEventListener('click', e => { if (now && document.activeElement === now.page && !now.el.contains(e.target)) now.page.blur(); }, true);
