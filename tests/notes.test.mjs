import test from 'node:test';
import assert from 'node:assert/strict';
import * as n from '../public/js/note-doc.js';
import { readDrawing, thin } from '../public/js/drawing.js';

const make = (...l) => ({ look: {}, lines: l.map(([t, x]) => n.line(t, [[x, '']])) }), at = (l, c) => ({ l, c }), flat = d => d.lines.map(l => `${l.t}:${n.wordsOf(l)}`);
test('notes survive saving, and anything strange is shown as plain words', () => {
  const d = { look: { paper: 'mango', font: 'hand' }, lines: [n.line('h', [['Tea', 'b1']]), n.line('k', [['milk', ''], [' & “sugar”', 'sA']])] };
  assert.deepEqual(n.readNote(n.writeNote(d)), d); assert.equal(n.plainNote(n.writeNote(d)), 'Tea\n☐ milk & “sugar”');
  assert.deepEqual(flat(n.readNote('old words\nsecond')), ['p:old words', 'p:second']);
  for (const bad of ['{"v":1,"lines":7}', '{"v":1,broken', null, undefined, '']) assert.ok(n.readNote(bad).lines.length >= 1);
  const odd = n.readNote('{"v":1,"look":{"paper":"x onload","font":"constructor"},"lines":[["constructor",["hi","bZ<"]],["k",5,null],"x"]}');
  assert.deepEqual(odd, { look: {}, lines: [n.line('p', [['hi', 'b']]), n.line('k', [['5', '']])] });
});
test('marks go on and come off exactly what was chosen', () => {
  const d = make(['p', 'hello there'], ['p', 'you']);
  const b = n.mark(d, at(0, 6), at(1, 2), 'b'); assert.deepEqual(b.lines[0].s, [['hello ', ''], ['there', 'b']]); assert.deepEqual(b.lines[1].s, [['yo', 'b'], ['u', '']]);
  assert.deepEqual(n.mark(b, at(0, 6), at(1, 2), 'b'), d);
  assert.deepEqual(n.mark(b, at(0, 0), at(0, 11), 'b').lines[0].s, [['hello there', 'b']]);
  const c = n.mark(n.mark(d, at(0, 0), at(0, 5), '1'), at(0, 0), at(0, 5), '2'); assert.deepEqual(c.lines[0].s[0], ['hello', '2']);
  assert.deepEqual(n.plainMarks(b, at(0, 0), at(1, 3)), d);
});
test('Enter and Backspace behave like a notepad', () => {
  let r = n.enter(make(['x', 'milk']), at(0, 4), at(0, 4)); assert.deepEqual(flat(r.d), ['x:milk', 'k:']); assert.deepEqual(r.at, at(1, 0));
  r = n.enter(r.d, r.at, r.at); assert.deepEqual(flat(r.d), ['x:milk', 'p:']);
  assert.deepEqual(flat(n.enter(make(['h', 'Title']), at(0, 5), at(0, 5)).d), ['h:Title', 'p:']); assert.deepEqual(flat(n.enter(make(['l', 'onetwo']), at(0, 3), at(0, 3)).d), ['l:one', 'l:two']);
  assert.deepEqual(flat(n.enter(make(['h', 'Title']), at(0, 0), at(0, 0)).d), ['p:', 'h:Title']); assert.deepEqual(flat(n.enter(make(['p', 'abc'], ['k', 'def']), at(0, 1), at(1, 2)).d), ['p:a', 'p:f']);
  assert.deepEqual(flat(n.back(make(['p', 'a'], ['k', 'b']), at(1, 0)).d), ['p:a', 'p:b']); r = n.back(make(['k', 'a'], ['p', 'b']), at(1, 0)); assert.deepEqual([flat(r.d), r.at], [['k:ab'], at(0, 1)]);
  assert.equal(n.back(make(['p', 'a']), at(0, 0)), null); assert.equal(n.back(make(['k', 'a']), at(0, 1)), null);
});
test('tick boxes, kinds, shortcuts and pasting', () => {
  const d = make(['p', 'a'], ['x', 'b']); assert.deepEqual(flat(n.setKind(d, 0, 1, 'k')), ['k:a', 'x:b']); assert.deepEqual(flat(n.setKind(n.setKind(d, 0, 1, 'k'), 0, 1, 'k')), ['p:a', 'p:b']);
  assert.deepEqual(flat(n.tick(n.tick(d, 1), 0)), ['p:a', 'k:b']); assert.deepEqual(n.ticks(n.writeNote(d)), { all: 1, done: 1 });
  assert.deepEqual(flat(n.shortcut(make(['p', '[] eggs']), at(0, 3)).d), ['k:eggs']); assert.equal(n.shortcut(make(['p', 'a - ']), at(0, 4)), null);
  const r = n.insert(make(['p', 'start end']), at(0, 6), at(0, 6), n.fromText('one\r\n- two\n[x] three ')); assert.deepEqual(flat(r.d), ['p:start one', 'l:two', 'x:three end']); assert.deepEqual(r.at, at(2, 6));
  assert.deepEqual(flat(n.insert(make(['p', 'abc'], ['k', 'def']), at(0, 1), at(1, 1), [n.line()]).d), ['p:aef']);
  assert.match(n.plainNote(n.joinNotes('mine', n.writeNote(d))), /mine\n\na\n☑ b/); assert.equal(n.nameNote({ body: n.writeNote(make(['p', ' '], ['h', 'Plan'])) }), 'Plan');
});
const ID = 'pic:00112233445566778899', shape = d => d.lines.map(l => (n.isBlock(l) ? `${l.t}#` : `${l.t}:${n.wordsOf(l)}`));
test('pictures, tables and dividers are saved, and only what belongs in them', () => {
  const d = { look: {}, lines: [n.line('h', [['Trip', '']], 'c'), n.block('i', { id: ID, size: 'half', cap: 'Sea' }), n.newTable(2, 2), n.block('r', { way: 'wave' }), n.line()] };
  assert.deepEqual(n.readNote(n.writeNote(d)), d); assert.match(n.plainNote(n.writeNote(d)), /^Trip\nSea\n \| \n/); assert.deepEqual(n.picsIn(n.writeNote(d)), [ID]);
  assert.ok(n.writeNote(make(['p', 'a'])).startsWith('{"v":1,')); assert.ok(n.writeNote(d).startsWith('{"v":2,'));
  for (const bad of [['i', { id: 'javascript:x' }], ['i', null], ['i'], ['t', { rows: 5 }], ['t', { rows: [] }], ['t', []]]) assert.deepEqual(shape(n.readNote(JSON.stringify({ v: 1 }).replace('}', `,"lines":[${JSON.stringify(bad)},["p","ok"]]}`))), ['p:ok']);
  const t = n.readNote(JSON.stringify({ v: 2 }).replace('}', `,"lines":[["t",{"rows":[["a"],["b",${'1,'.repeat(20)}2],7],"tint":"x y"}]]}`)).lines; assert.equal(t[0].x.rows.length, 2); assert.ok(t[0].x.rows.every(r => r.length === n.MOST.cols)); assert.equal(t[0].x.tint, ''); assert.equal(t[1].t, 'p');
  assert.deepEqual(shape(n.readNote(n.swapPics(n.writeNote(d), new Map()))), ['h:Trip', 't#', 'r#', 'p:']); assert.deepEqual(shape(n.readNote(n.addPics('', [ID]))), ['i#', 'p:']); assert.deepEqual(shape(n.readNote(n.addPics('old', [ID]))), ['p:old', 'i#', 'p:']);
});
test('words around a picture behave', () => {
  const pic = n.block('i', { id: ID }); let r = n.putBlock(make(['p', 'a'], ['p', '']), at(1, 0), pic); assert.deepEqual(shape(r.d), ['p:a', 'i#', 'p:']); assert.deepEqual(r.at, at(2, 0));
  r = n.putBlock(r.d, at(0, 1), n.newTable()); assert.deepEqual(shape(r.d), ['p:a', 't#', 'p:', 'i#', 'p:']);
  assert.deepEqual(shape(n.back(r.d, at(4, 0)).d), ['p:a', 't#', 'p:', 'p:']); assert.deepEqual(shape(n.drop({ look: {}, lines: [pic] }, 0)), ['p:']);
  assert.deepEqual(shape(n.insert(r.d, at(0, 1), at(4, 0), [n.line()]).d), ['p:a']); assert.deepEqual(n.mark(r.d, at(0, 0), at(4, 0), 'b').lines[1], r.d.lines[1]); assert.deepEqual(shape(n.setKind(r.d, 0, 4, 'k')), ['k:a', 't#', 'k:', 'i#', 'k:']);
  assert.deepEqual(shape(n.move(r.d, 3, -1)), ['p:a', 't#', 'i#', 'p:', 'p:']); assert.equal(n.move(r.d, 3, 1), r.d); assert.deepEqual(shape(n.enter(r.d, at(1, 0), at(1, 0)).d).slice(0, 3), ['p:a', 't#', 'p:']);
  const c = n.align(make(['p', 'ab']), 0, 0, 'c'); assert.equal(n.enter(c, at(0, 1), at(0, 1)).d.lines[1].a, 'c'); assert.equal(n.mark(c, at(0, 0), at(0, 1), 'z').lines[0].a, 'c');
});
test('tables grow and shrink within limits', () => {
  let x = n.newTable(2, 2).x; x = n.reshape({ ...x, rows: [['a', 'b'], ['c', 'd']] }, 'row', { r: 0, c: 0 }); assert.deepEqual(x.rows, [['a', 'b'], ['', ''], ['c', 'd']]);
  x = n.reshape(n.reshape(x, 'nocol', { r: 0, c: 0 }), 'norow', { r: 1, c: 0 }); assert.deepEqual(x.rows, [['b'], ['d']]); assert.equal(n.reshape(x, 'nocol', { r: 0, c: 0 }), x);
  for (let i = 0; i < 60; i++) x = n.reshape(n.reshape(x, 'row'), 'col'); assert.deepEqual([x.rows.length, x.rows[0].length], [n.MOST.rows, n.MOST.cols]);
});
test('only real strokes get into a drawing', () => {
  const ok = { c: '#a5432c', w: 5, d: thin([[1, 2], [3, 4], [5.5, 6]]) }; assert.match(ok.d, /^M1 2Q3 4 /);
  assert.deepEqual(readDrawing(JSON.stringify({ w: 400, h: 300, strokes: [ok, { ...ok, c: 'url(x)' }, { ...ok, d: 'M1 1"/><script>' }, { ...ok, w: '9' }, null] })), { w: 400, h: 300, strokes: [ok] });
  for (const bad of ['', '{', 'null', '{"strokes":1}', undefined]) assert.equal(readDrawing(bad), null);
});
