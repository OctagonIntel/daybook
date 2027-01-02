import test from 'node:test';
import assert from 'node:assert/strict';
import { TINTS, TOPICS, MOST_TOPICS, tidyTopics, goalTopic, eventTopic, blendDay } from '../public/js/tints.js';
import { thrown, flight } from '../public/js/toss.js';

test('topics start with a colour each, and a saved list is cleaned up', () => {
  assert.equal(new Set(TOPICS.map(t => t.tint)).size, TOPICS.length);
  assert.ok(TOPICS.every(t => TINTS.some(([v]) => v && v === t.tint)));
  assert.equal(tidyTopics(undefined), TOPICS);
  assert.deepEqual(tidyTopics([]), []);
  assert.deepEqual(tidyTopics([{ id: 'a', name: ' Choir ', tint: 'x y' }, null, { id: 'b', name: ' ' }, { name: 'no id' }]), [{ id: 'a', name: 'Choir', tint: '' }]);
  assert.equal(tidyTopics(Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, name: 'x', tint: '1' }))).length, MOST_TOPICS);
});
test('an event follows its goal and a goal its kind, until you pick something else', () => {
  const exam = { area: 'education' }, name = (p, g) => eventTopic(TOPICS, p, g)?.name;
  assert.equal(goalTopic(TOPICS, exam).id, 'study');
  assert.equal(goalTopic(TOPICS, { ...exam, topic: 'work' }).id, 'work');
  assert.equal(goalTopic(TOPICS, { ...exam, topic: 'none' }), null);
  assert.equal(goalTopic(TOPICS, { area: 'other' }), null);
  assert.equal(name({}, exam), 'Study');
  assert.equal(name({ topic: 'health' }, exam), 'Health');
  assert.equal(name({ topic: 'none' }, exam), undefined);
  assert.equal(name({ topic: 'removed' }), undefined);
});
test('a day shows each topic once, the biggest first', () => {
  const [work, study] = TOPICS;
  assert.deepEqual(blendDay([{ topic: study }, { topic: work, tint: '6' }, { topic: work }, { tint: '6' }, {}]).map(x => [x.name, x.tint, x.n]), [['Work', '4', 2], ['Study', '3', 1], ['', '6', 1]]);
});
test('throwing needs speed, and every throw comes down inside the screen', () => {
  const go = (dx, dy) => Array.from({ length: 6 }, (_, i) => ({ x: 200 + dx * i, y: 400 + dy * i, t: 1000 + i * 16 }));
  assert.equal(thrown(go(2, 1), 1085), null);
  assert.equal(thrown(go(20, -20), 1500), null);
  const box = { left: 34, right: 341, top: 76, floor: 700, lands: () => null };
  for (const [dx, dy] of [[20, -20], [-90, -90], [90, 5], [0, -200], [0, 60]]) { const v = thrown(go(dx, dy), 1085), path = flight({ x: 200, y: 400 }, v, box); assert.ok(Math.hypot(v.x, v.y) < 2.61); assert.ok(path.every(p => p.x >= 34 && p.x <= 341 && p.y <= 700)); assert.equal(path.at(-1).y, 700); assert.ok(path.length < 300); }
  const on = { ...box, lands: (x, a, b) => (a < 500 && b >= 500 ? 'shelf' : null) };
  assert.equal(flight({ x: 200, y: 400 }, { x: 0.3, y: -1 }, on).on, 'shelf');
});
