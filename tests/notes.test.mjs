import test from 'node:test';
import assert from 'node:assert/strict';
import * as n from '../public/js/note-doc.js';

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
