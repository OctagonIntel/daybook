// What a note is made of, and everything that can be done to it. No screen here, so the tests can run it.
// A note is { look, lines }. A line is { t, s }: its kind and its pieces of text, each [words, marks], and a for centred or right.
// Pictures, tables and dividers are lines too, with { t, s: [], x } and no words to put a cursor in. It is saved as short JSON, and
// anything that isn't ours is read as plain text, so older notes and notes from other people are always safe to show.
export const KINDS = { p: 'Text', h: 'Heading', g: 'Small heading', k: 'Tick box', x: 'Ticked', l: 'Bullets', n: 'Numbers', q: 'Quote', o: 'Box' };
export const BLOCKS = { i: 'Picture', t: 'Table', r: 'Divider' };
const MARKS = 'bius12345678ABCDEFxyzremh', GROUPS = ['12345678', 'ABCDEF', 'xyz', 'remh']; // bold italic underline struck, then inks, highlighters, sizes and letterings
export const LOOKS = {
  font: ['', 'rounded', 'serif', 'mono', 'hand', 'script', 'poster', 'news'], size: ['', 'small', 'large', 'huge'], gap: ['', 'snug', 'airy'],
  paper: ['', 'cream', 'lychee', 'matcha', 'mango', 'taro', 'peach', 'sage', 'sand', 'rose', 'kraft', 'night', 'cocoa', 'pine', 'wine'], lines: ['', 'ruled', 'squares', 'dots', 'margin'],
  edge: ['', 'tape', 'stitch', 'washi', 'frame', 'fold'], box: ['', 'wide', 'tall', 'big'],
};
const tidyMarks = f => [...MARKS].filter(m => String(f || '').includes(m)).join('');
const tidyLook = l => Object.fromEntries(Object.entries(LOOKS).filter(([k, v]) => l?.[k] && v.includes(l[k])).map(([k]) => [k, l[k]]));
// Neighbours with the same marks become one piece, and empty ones go.
function tidy(s) {
  const out = [];
  for (const [x, f] of s) { if (!x) continue; if (out.length && out.at(-1)[1] === f) out.at(-1)[0] += x; else out.push([x, f]); }
  return out;
}
export const line = (t = 'p', s = [], a = '') => (a ? { t, s: tidy(s), a } : { t, s: tidy(s) });
const redo = (l, s) => line(l.t, s, l.a); // the same line with other words
export const isBlock = l => !!l?.x;
// What a picture, table or divider may hold. Anything else in there is left behind.
export const MOST = { rows: 40, cols: 8, cell: 500 };
const one = (v, ...ok) => (ok.includes(v) ? v : ok[0]), words = (v, n) => String(v ?? '').replace(/[\n\u200b]/g, ' ').slice(0, n);
function tidyBlock(t, x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  if (t === 'r') return { way: one(x.way, 'line', 'dots', 'wave') };
  if (t === 'i') return /^pic:[0-9a-f]{20}$/.test(x.id) ? { id: x.id, size: one(x.size, 'full', 'half', 'small'), at: one(x.at, 'mid', 'left', 'right'), frame: one(x.frame, 'round', 'plain', 'photo', 'tape'), cap: words(x.cap, 160) } : null;
  if (t !== 't' || !Array.isArray(x.rows)) return null;
  const rows = x.rows.filter(Array.isArray).slice(0, MOST.rows), cols = Math.min(MOST.cols, Math.max(1, ...rows.map(r => r.length)));
  return rows.length ? { rows: rows.map(r => Array.from({ length: cols }, (_, i) => String(r[i] ?? '').slice(0, MOST.cell))), head: !!x.head, tint: one(x.tint, '', 'A', 'B', 'C', 'D') } : null;
}
export const block = (t, x) => { const ok = Object.hasOwn(BLOCKS, t) && tidyBlock(t, x); return ok ? { t, s: [], x: ok } : null; };
export const newTable = (rows = 3, cols = 3) => block('t', { rows: Array.from({ length: rows }, () => Array(cols).fill('')), head: true });
// There is always a line to write on after the last picture or table.
const closed = lines => (!lines.length || isBlock(lines.at(-1)) ? [...lines, line()] : lines);
const plainLine = text => {
  const m = text.match(/^\s*(?:[-*]\s+)?\[( |x|X|)\]\s+(.*)$/) || text.match(/^\s*([☐☑])\s*(.*)$/); if (m) return line(/[xX☑]/.test(m[1]) ? 'x' : 'k', [[m[2], '']]);
  const b = text.match(/^\s*[-*•]\s+(.*)$/); return b ? line('l', [[b[1], '']]) : line('p', [[text, '']]);
};
export const fromText = text => String(text || '').replace(/\r\n?/g, '\n').replace(/\u200b/g, '').split('\n').map(plainLine);
const readPiece = p => { const [x, f] = Array.isArray(p) ? [String(p[0] ?? ''), tidyMarks(p[1])] : [String(p ?? ''), '']; return [x.replace(/[\n\u200b]/g, ''), f]; };
// The kind may carry a second letter for centred or right: "hc" is a centred heading.
function readLine([t, ...s]) {
  if (Object.hasOwn(BLOCKS, t)) return block(t, s[0]);
  const k = String(t)[0], known = String(t).length <= 2 && Object.hasOwn(KINDS, k);
  return line(known ? k : 'p', s.map(readPiece), known && 'cr'.includes(String(t)[1] || '-') ? t[1] : '');
}
export function readNote(text) {
  if (typeof text === 'string' && /^\{"v":[12],/.test(text)) try {
    const d = JSON.parse(text);
    if (Array.isArray(d.lines)) return { look: tidyLook(d.look), lines: closed(d.lines.filter(Array.isArray).map(readLine).filter(Boolean)) };
  } catch { /* not ours after all */ }
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(x => line('p', [[x, '']]));
  return { look: {}, lines };
}
export const writeNote = d => JSON.stringify({ v: d.lines.some(isBlock) ? 2 : 1, look: d.look, lines: d.lines.map(l => (isBlock(l) ? [l.t, l.x] : [l.t + (l.a || ''), ...l.s.map(([x, f]) => (f ? [x, f] : x))])) });
export const wordsOf = l => l.s.map(p => p[0]).join('');
// Plain words, for search, copying and comparing.
const plainBlock = ({ t, x }) => (t === 't' ? x.rows.map(r => r.join(' | ')).join('\n') : t === 'i' ? x.cap || 'Picture' : '———');
export const plainNote = text => { let n = 0; return readNote(text).lines.map(l => { if (isBlock(l)) { n = 0; return plainBlock(l); } n = l.t === 'n' ? n + 1 : 0; return ({ k: '☐ ', x: '☑ ', l: '• ', n: `${n}. ` }[l.t] || '') + wordsOf(l); }).join('\n').trim(); };
export const nameNote = n => n.title?.trim() || (readNote(n.body).lines.map(l => (l.t === 't' ? l.x.rows.flat().find(x => x.trim()) : l.x?.cap) || wordsOf(l)).find(x => x.trim()) || (picsIn(n.body).length ? 'Picture' : 'Untitled')).trim().slice(0, 80);
export const joinNotes = (a, b) => { const x = readNote(a), y = readNote(b); return writeNote({ look: y.look, lines: [...x.lines, line(), ...y.lines] }); };
export const picsIn = text => [...new Set(readNote(text).lines.filter(l => l.t === 'i' && isBlock(l)).map(l => l.x.id))];
export const addPics = (text, ids) => { const d = readNote(text), lines = d.lines.length === 1 && !isBlock(d.lines[0]) && !size(d.lines[0]) ? [] : d.lines; return writeNote({ ...d, lines: closed([...lines, ...ids.map(id => block('i', { id })).filter(Boolean)]) }); };
// The same note with other pictures in their place. One that isn't in the list is left out.
export const swapPics = (text, to) => { const d = readNote(text); return writeNote({ ...d, lines: closed(d.lines.flatMap(l => (l.t !== 'i' || !isBlock(l) ? [l] : to.has(l.x.id) ? [block('i', { ...l.x, id: to.get(l.x.id) })] : []))) }); };
export const ticks = text => { const l = readNote(text).lines.filter(x => 'kx'.includes(x.t)); return { all: l.length, done: l.filter(x => x.t === 'x').length }; };

// ---------- changes. Places are { l, c }: which line, and how many letters in. ----------
const size = l => wordsOf(l).length;
function part(l, a, b = Infinity) { const out = []; let at = 0; for (const [x, f] of l.s) { const s = x.slice(Math.max(0, a - at), Math.max(0, b - at)); if (s) out.push([s, f]); at += x.length; } return out; }
const edit = (d, lines) => ({ ...d, lines });
export const order = (a, b) => (a.l < b.l || (a.l === b.l && a.c <= b.c) ? [a, b] : [b, a]);
// The marks every chosen letter has. With nothing chosen, the ones you'd carry on typing in.
export function marksAt(d, from, to) {
  if (from.l === to.l && from.c === to.c) { const l = d.lines[from.l]; return l ? (part(l, Math.max(0, from.c - 1), Math.max(1, from.c))[0]?.[1] || '') : ''; }
  let all = null;
  for (let i = from.l; i <= to.l; i++) if (!isBlock(d.lines[i])) for (const [, f] of part(d.lines[i], i === from.l ? from.c : 0, i === to.l ? to.c : Infinity)) all = all === null ? f : [...all].filter(m => f.includes(m)).join('');
  return all || '';
}
// Only one colour of ink and one of highlighter at a time; choosing the same again takes it off.
export function toggleMark(f, m, off = f.includes(m)) { const group = GROUPS.find(g => g.includes(m)) || m, rest = [...f].filter(x => !group.includes(x)).join(''); return tidyMarks(off ? rest : rest + m); }
export function mark(d, from, to, m) {
  const off = marksAt(d, from, to).includes(m);
  return edit(d, d.lines.map((l, i) => { if (i < from.l || i > to.l || isBlock(l)) return l; const a = i === from.l ? from.c : 0, b = i === to.l ? to.c : Infinity; return redo(l, [...part(l, 0, a), ...part(l, a, b).map(([x, f]) => [x, off === f.includes(m) ? toggleMark(f, m, off) : f]), ...part(l, b)]); }));
}
export function plainMarks(d, from, to) { return edit(d, d.lines.map((l, i) => { if (i < from.l || i > to.l || isBlock(l)) return l; const a = i === from.l ? from.c : 0, b = i === to.l ? to.c : Infinity; return redo(l, [...part(l, 0, a), ...part(l, a, b).map(([x]) => [x, '']), ...part(l, b)]); })); }
export function setKind(d, a, b, t) {
  const same = l => l.t === t || (t === 'k' && l.t === 'x'), off = d.lines.slice(a, b + 1).filter(l => !isBlock(l)).every(same);
  return edit(d, d.lines.map((l, i) => (i < a || i > b || isBlock(l) ? l : off ? { ...l, t: 'p' } : same(l) ? l : { ...l, t })));
}
export const align = (d, a, b, way) => edit(d, d.lines.map((l, i) => (i < a || i > b || isBlock(l) ? l : line(l.t, l.s, way))));
export const tick = (d, i) => edit(d, d.lines.map((l, j) => (j === i && 'kx'.includes(l.t) ? { ...l, t: l.t === 'k' ? 'x' : 'k' } : l)));
// Puts lines in place of what was chosen. Gives back where the cursor ends up.
export function insert(d, from, to, lines) {
  const head = part(d.lines[from.l], 0, from.c), tail = part(d.lines[to.l], to.c), first = d.lines[from.l], only = lines.length === 1;
  const own = !isBlock(first) && (first.t !== 'p' || head.length), out = lines.map((l, i) => (i ? l : line(own ? first.t : l.t, [...head, ...l.s], own ? first.a : l.a))), end = { l: from.l + out.length - 1, c: size(out.at(-1)) };
  out[out.length - 1] = redo(out.at(-1), [...out.at(-1).s, ...tail]);
  return { d: edit(d, [...d.lines.slice(0, from.l), ...out, ...d.lines.slice(to.l + 1)]), at: only ? { l: from.l, c: from.c + size(lines[0]) } : end };
}
// Enter: the next line carries on the list. On an empty list line it ends the list instead. After a heading comes plain text.
export function enter(d, from, to) {
  const l = d.lines[from.l];
  if (isBlock(l)) return { d: edit(d, [...d.lines.slice(0, from.l + 1), line(), ...d.lines.slice(from.l + 1)]), at: { l: from.l + 1, c: 0 } };
  if (from.l === to.l && !size(l) && l.t !== 'p') return { d: edit(d, d.lines.map((x, i) => (i === from.l ? line() : x))), at: { l: from.l, c: 0 } };
  const next = { x: 'k', h: 'p', g: 'p' }[l.t] || l.t, start = !from.c && from.l === to.l; // pressed at the very start, the words keep their kind
  return { d: edit(d, [...d.lines.slice(0, from.l), line(start && 'hg'.includes(l.t) ? 'p' : start && l.t === 'x' ? 'k' : l.t, part(l, 0, from.c), l.a), line(start ? l.t : next, part(d.lines[to.l], to.c), l.a), ...d.lines.slice(to.l + 1)]), at: { l: from.l + 1, c: 0 } };
}
// Backspace at the start of a list line or heading makes it plain first. Returns null when it should just delete as usual.
export function back(d, at) {
  if (at.c) return null;
  if (d.lines[at.l].t !== 'p') return { d: edit(d, d.lines.map((l, i) => (i === at.l ? { ...l, t: 'p' } : l))), at };
  if (!at.l) return null;
  const up = d.lines[at.l - 1];
  if (isBlock(up)) return { d: drop(d, at.l - 1), at: { l: at.l - 1, c: 0 } };
  return { d: edit(d, [...d.lines.slice(0, at.l - 1), redo(up, [...up.s, ...d.lines[at.l].s]), ...d.lines.slice(at.l + 1)]), at: { l: at.l - 1, c: size(up) } };
}
// Pictures, tables and dividers: putting one in after the cursor's line, changing it, moving it, taking it out.
export function putBlock(d, at, b) {
  const here = d.lines[at.l], empty = !isBlock(here) && !size(here), i = empty ? at.l : at.l + 1, lines = closed([...d.lines.slice(0, i), b, ...d.lines.slice(empty ? i + 1 : i)]);
  if (isBlock(lines[i + 1])) lines.splice(i + 1, 0, line());
  return { d: edit(d, lines), at: { l: i + 1, c: 0 }, i };
}
export const drop = (d, i) => edit(d, closed(d.lines.filter((_, j) => j !== i)));
export const change = (d, i, x) => edit(d, d.lines.map((l, j) => (j === i && isBlock(l) ? block(l.t, { ...l.x, ...x }) || l : l)));
export function move(d, i, by) { const j = i + by, lines = [...d.lines]; if (j < 0 || j >= lines.length || (by > 0 && j === lines.length - 1 && isBlock(lines[i]) && !size(lines[j]))) return d; [lines[i], lines[j]] = [lines[j], lines[i]]; return edit(d, closed(lines)); }
// Rows and columns. "at" is the cell you were in.
export function reshape(x, what, at = { r: x.rows.length - 1, c: x.rows[0].length - 1 }) {
  const { rows } = x, cols = rows[0].length;
  if (what === 'row' && rows.length < MOST.rows) return { ...x, rows: [...rows.slice(0, at.r + 1), Array(cols).fill(''), ...rows.slice(at.r + 1)] };
  if (what === 'col' && cols < MOST.cols) return { ...x, rows: rows.map(r => [...r.slice(0, at.c + 1), '', ...r.slice(at.c + 1)]) };
  if (what === 'norow' && rows.length > 1) return { ...x, rows: rows.filter((_, i) => i !== at.r) };
  if (what === 'nocol' && cols > 1) return { ...x, rows: rows.map(r => r.filter((_, i) => i !== at.c)) };
  return x;
}
// Typing "- ", "1. ", "# " or "[] " at the start of a line begins that kind of line.
const SHORT = { '- ': 'l', '* ': 'l', '1. ': 'n', '# ': 'h', '## ': 'g', '[] ': 'k', '[ ] ': 'k', '> ': 'q' };
export function shortcut(d, at) {
  const l = d.lines[at.l], t = l?.t === 'p' && SHORT[wordsOf(l).slice(0, at.c).replaceAll('\u00a0', ' ')];
  return t ? { d: edit(d, d.lines.map((x, i) => (i === at.l ? line(t, part(l, at.c)) : x))), at: { l: at.l, c: 0 } } : null;
}
