import test from 'node:test';
import assert from 'node:assert/strict';
import { fromShared } from '../public/js/safekeeping.js';
import { addPics, swapPics, picsIn } from '../public/js/note-doc.js';

const T = '00000000-0000-0000-0000-000000000001', P = 'pic:' + '0a'.repeat(10), Q = 'pic:' + '0b'.repeat(10);
test('pictures of a shared note come back with it, and strays don’t', () => {
  const pic = { strokes: false, data: 'data:image/webp;base64,AA', w: 2, h: 1 }, out = fromShared([{ id: T, kind: 'note', title: 'Trip', body: addPics('', [P]), pics: [{ id: P, ...pic }, { id: Q, ...pic }, null, { id: P }] }]);
  assert.deepEqual(out.map(r => r.type), ['note', 'pic']); assert.equal(out[1].id, P); assert.equal(out[1].note, out[0].id); assert.equal(out[1].w, 2);
});
test('sharing gives pictures new names and leaves out the ones that are missing', () => {
  assert.deepEqual(picsIn(swapPics(addPics('', [P, Q]), new Map([[P, Q]]))), [Q]);
});
