import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, counted, leave, back, decide, pause, resume, wake, bake, BUNS, length } from '../public/js/modules/study-clock.js';
const M = 60000, T = 1e12;
// Moments are minutes after an arbitrary start.
const at = f => (s, now) => f(s, T + now), c = { leave: at(leave), back: at(back), pause: at(pause), resume: at(resume), counted: at(counted) };

test('the clock only counts time you were there', () => {
  let s = fresh(T);
  s = c.back(c.leave(s, 10 * M), 10 * M + 5000); // a glance
  assert.deepEqual([c.counted(s, 11 * M), s.gap], [11 * M, 0]);
  s = c.back(c.leave(s, 20 * M), 26 * M); // six minutes elsewhere
  assert.deepEqual([c.counted(s, 27 * M), s.gap], [21 * M, 6 * M]);
  assert.deepEqual([c.counted(decide(s, true), 27 * M), decide(s, true).slips], [27 * M, 0]);
  assert.deepEqual([c.counted(decide(s, false), 27 * M), decide(s, false).slips], [21 * M, 1]);
  s = c.pause(decide(s, false), 30 * M);
  assert.equal(c.counted(s, 99 * M), 24 * M);
  assert.equal(c.counted(c.leave(s, 40 * M), 50 * M), 24 * M);
  assert.equal(c.counted(c.resume(s, 100 * M), 101 * M), 25 * M);
});
test('leaving twice adds up, and a crash counts only to the last heartbeat', () => {
  let s = fresh(T);
  s = c.back(c.leave(s, M), 3 * M); s = c.back(c.leave(s, 4 * M), 5 * M);
  assert.deepEqual([s.gap, c.counted(s, 5 * M)], [3 * M, 2 * M]);
  const d = c.back(wake({ ...fresh(T), beat: T + 5 * M }), 65 * M);
  assert.deepEqual([c.counted(d, 65 * M), d.gap], [5 * M, 60 * M]);
});
test('buns', () => {
  const s = (date, minutes, more) => ({ id: date + minutes, date, minutes, hour: 14, slips: 1, begun: 0, ...more });
  const ids = l => bake(l).map(x => x.bun.id);
  assert.deepEqual(ids([s('2027-01-04', 9)]), []);
  assert.deepEqual(ids([s('2027-01-04', 12)]), ['plain']);
  assert.deepEqual(ids([s('2027-01-04', 30, { slips: 0 })]), ['still']);
  assert.deepEqual(ids([s('2027-01-04', 12), s('2027-01-04', 12, { begun: 1 })]), ['plain', 'batch']);
  assert.ok(ids(['04', '05', '06', '07', '08'].map(d => s('2027-01-' + d, 12))).includes('five'));
  assert.equal(ids([s('2027-01-04', 12), s('2027-01-12', 12)])[1], 'comeback');
  assert.ok(ids([s('2027-01-04', 590), s('2027-01-05', 20)]).includes('ten'));
  assert.equal(new Set(BUNS.map(b => b.id)).size, BUNS.length);
  assert.deepEqual([length(45), length(60), length(135)], ['45 min', '1 h', '2 h 15 min']);
});
