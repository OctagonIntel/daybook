// What a note is made of, and everything that can be done to it. No screen here, so the tests can run it.
// A note is { look, lines }. A line is { t, s }: its kind and its pieces of text, each [words, marks]. It is saved as short JSON, and
// anything that isn't ours is read as plain text, so older notes and notes from other people are always safe to show.
export const KINDS = { p: 'Text', h: 'Heading', g: 'Small heading', k: 'Tick box', x: 'Ticked', l: 'Bullets', n: 'Numbers', q: 'Quote' };
const MARKS = 'bius1234ABCD', INK = '1234', PEN = 'ABCD'; // bold italic underline struck, colours of ink, colours of highlighter
export const LOOKS = { font: ['', 'rounded', 'serif', 'mono', 'hand'], size: ['', 'small', 'large', 'huge'], paper: ['', 'cream', 'lychee', 'matcha', 'mango', 'taro', 'night'], lines: ['', 'ruled', 'squares', 'dots'] };
const tidyMarks = f => [...MARKS].filter(m => String(f || '').includes(m)).join('');
const tidyLook = l => Object.fromEntries(Object.entries(LOOKS).filter(([k, v]) => l?.[k] && v.includes(l[k])).map(([k]) => [k, l[k]]));
// Neighbours with the same marks become one piece, and empty ones go.
function tidy(s) {
  const out = [];
  for (const [x, f] of s) { if (!x) continue; if (out.length && out.at(-1)[1] === f) out.at(-1)[0] += x; else out.push([x, f]); }
  return out;
}
export const line = (t = 'p', s = []) => ({ t, s: tidy(s) });
const plainLine = text => {
  const m = text.match(/^\s*(?:[-*]\s+)?\[( |x|X|)\]\s+(.*)$/) || text.match(/^\s*([☐☑])\s*(.*)$/); if (m) return line(/[xX☑]/.test(m[1]) ? 'x' : 'k', [[m[2], '']]);
  const b = text.match(/^\s*[-*•]\s+(.*)$/); return b ? line('l', [[b[1], '']]) : line('p', [[text, '']]);
};
export const fromText = text => String(text || '').replace(/\r\n?/g, '\n').replace(/\u200b/g, '').split('\n').map(plainLine);
export function readNote(text) {
  if (typeof text === 'string' && text.startsWith('{"v":1,')) try {
    const d = JSON.parse(text);
    if (Array.isArray(d.lines)) { const lines = d.lines.filter(Array.isArray).map(([t, ...s]) => line(Object.hasOwn(KINDS, t) ? t : 'p', s.map(p => (Array.isArray(p) ? [String(p[0] ?? ''), tidyMarks(p[1])] : [String(p ?? ''), ''])).map(([x, f]) => [x.replace(/[\n\u200b]/g, ''), f]))); return { look: tidyLook(d.look), lines: lines.length ? lines : [line()] }; }
  } catch { /* not ours after all */ }
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(x => line('p', [[x, '']]));
  return { look: {}, lines };
}
export const writeNote = d => JSON.stringify({ v: 1, look: d.look, lines: d.lines.map(l => [l.t, ...l.s.map(([x, f]) => (f ? [x, f] : x))]) });
export const wordsOf = l => l.s.map(p => p[0]).join('');
// Plain words, for search, copying and comparing.
export const plainNote = text => { let n = 0; return readNote(text).lines.map(l => { n = l.t === 'n' ? n + 1 : 0; return ({ k: '☐ ', x: '☑ ', l: '• ', n: `${n}. ` }[l.t] || '') + wordsOf(l); }).join('\n').trim(); };
export const nameNote = n => n.title?.trim() || (readNote(n.body).lines.map(wordsOf).find(x => x.trim()) || 'Untitled').trim().slice(0, 80);
export const joinNotes = (a, b) => { const x = readNote(a), y = readNote(b); return writeNote({ look: y.look, lines: [...x.lines, line(), ...y.lines] }); };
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
  for (let i = from.l; i <= to.l; i++) for (const [, f] of part(d.lines[i], i === from.l ? from.c : 0, i === to.l ? to.c : Infinity)) all = all === null ? f : [...all].filter(m => f.includes(m)).join('');
  return all || '';
}
// Only one colour of ink and one of highlighter at a time; choosing the same again takes it off.
export function toggleMark(f, m, off = f.includes(m)) { const group = INK.includes(m) ? INK : PEN.includes(m) ? PEN : m, rest = [...f].filter(x => !group.includes(x)).join(''); return tidyMarks(off ? rest : rest + m); }
export function mark(d, from, to, m) {
  const off = marksAt(d, from, to).includes(m);
  return edit(d, d.lines.map((l, i) => { if (i < from.l || i > to.l) return l; const a = i === from.l ? from.c : 0, b = i === to.l ? to.c : Infinity; return line(l.t, [...part(l, 0, a), ...part(l, a, b).map(([x, f]) => [x, off === f.includes(m) ? toggleMark(f, m, off) : f]), ...part(l, b)]); }));
}
export function plainMarks(d, from, to) { return edit(d, d.lines.map((l, i) => { if (i < from.l || i > to.l) return l; const a = i === from.l ? from.c : 0, b = i === to.l ? to.c : Infinity; return line(l.t, [...part(l, 0, a), ...part(l, a, b).map(([x]) => [x, '']), ...part(l, b)]); })); }
export function setKind(d, a, b, t) {
  const same = l => l.t === t || (t === 'k' && l.t === 'x'), off = d.lines.slice(a, b + 1).every(same);
  return edit(d, d.lines.map((l, i) => (i < a || i > b ? l : off ? { ...l, t: 'p' } : same(l) ? l : { ...l, t })));
}
export const tick = (d, i) => edit(d, d.lines.map((l, j) => (j === i && 'kx'.includes(l.t) ? { ...l, t: l.t === 'k' ? 'x' : 'k' } : l)));
// Puts lines in place of what was chosen. Gives back where the cursor ends up.
export function insert(d, from, to, lines) {
  const head = part(d.lines[from.l], 0, from.c), tail = part(d.lines[to.l], to.c), first = d.lines[from.l], only = lines.length === 1;
  const keep = first.t !== 'p' || head.length ? first.t : lines[0].t, out = lines.map((l, i) => (i ? l : line(keep, [...head, ...l.s]))), end = { l: from.l + out.length - 1, c: size(out.at(-1)) };
  out[out.length - 1] = line(out.at(-1).t, [...out.at(-1).s, ...tail]);
  return { d: edit(d, [...d.lines.slice(0, from.l), ...out, ...d.lines.slice(to.l + 1)]), at: only ? { l: from.l, c: from.c + size(lines[0]) } : end };
}
// Enter: the next line carries on the list. On an empty list line it ends the list instead. After a heading comes plain text.
export function enter(d, from, to) {
  const l = d.lines[from.l];
  if (from.l === to.l && !size(l) && l.t !== 'p') return { d: edit(d, d.lines.map((x, i) => (i === from.l ? line() : x))), at: { l: from.l, c: 0 } };
  const next = { x: 'k', h: 'p', g: 'p' }[l.t] || l.t, start = !from.c && from.l === to.l; // pressed at the very start, the words keep their kind
  return { d: edit(d, [...d.lines.slice(0, from.l), line(start && 'hg'.includes(l.t) ? 'p' : start && l.t === 'x' ? 'k' : l.t, part(l, 0, from.c)), line(start ? l.t : next, part(d.lines[to.l], to.c)), ...d.lines.slice(to.l + 1)]), at: { l: from.l + 1, c: 0 } };
}
// Backspace at the start of a list line or heading makes it plain first. Returns null when it should just delete as usual.
export function back(d, at) {
  if (at.c) return null;
  if (d.lines[at.l].t !== 'p') return { d: edit(d, d.lines.map((l, i) => (i === at.l ? { ...l, t: 'p' } : l))), at };
  if (!at.l) return null;
  const up = d.lines[at.l - 1];
  return { d: edit(d, [...d.lines.slice(0, at.l - 1), line(up.t, [...up.s, ...d.lines[at.l].s]), ...d.lines.slice(at.l + 1)]), at: { l: at.l - 1, c: size(up) } };
}
// Typing "- ", "1. ", "# " or "[] " at the start of a line begins that kind of line.
const SHORT = { '- ': 'l', '* ': 'l', '1. ': 'n', '# ': 'h', '## ': 'g', '[] ': 'k', '[ ] ': 'k', '> ': 'q' };
export function shortcut(d, at) {
  const l = d.lines[at.l], t = l?.t === 'p' && SHORT[wordsOf(l).slice(0, at.c).replaceAll('\u00a0', ' ')];
  return t ? { d: edit(d, d.lines.map((x, i) => (i === at.l ? line(t, part(l, at.c)) : x))), at: { l: at.l, c: 0 } } : null;
}
