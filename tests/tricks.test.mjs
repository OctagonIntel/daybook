import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { TRICKS, played, learned, upNext } from '../public/js/tricks.js';

test('tricks come one at a time, with a bun worth three throws', () => {
  assert.ok(TRICKS.every((t, i) => !i || t.at > TRICKS[i - 1].at));
  assert.equal(played(undefined, undefined), 0);
  assert.equal(played({ n: 4 }, { id: 'treats', type: 'treats', plain: 2, gold: 1 }), 13);
  assert.equal(played({ n: 'x' }, { plain: -3 }), 0);
  assert.deepEqual(learned(2), []);
  assert.deepEqual(learned(8).map(t => t.id), ['dance', 'flip']);
  assert.equal(upNext(0).id, 'dance');
  assert.equal(upNext(1000), null);
  assert.equal(learned(1000).length, TRICKS.length);
});
test('every shortcut on the app icon has a picture and a page to open', () => {
  const m = JSON.parse(readFileSync('public/app.webmanifest', 'utf8')), app = readFileSync('public/js/app.js', 'utf8');
  assert.ok(m.shortcuts.length <= 4);
  for (const s of m.shortcuts) { assert.ok(existsSync('public/' + s.icons[0].src), s.name); assert.ok(app.includes(`'${new URL(s.url, 'https://a.example/').searchParams.get('view')}'`), s.name); }
});
