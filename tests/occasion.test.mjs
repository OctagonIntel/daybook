import test from 'node:test';
import assert from 'node:assert/strict';
import { occasion } from '../public/js/occasion.js';

test('Bao dresses for the day, big days first, and knows when not to', () => {
  const id = (...t) => occasion(t)?.id;
  assert.equal(id('Gym', 'Mum’s birthday'), 'birthday'); assert.equal(id('Flight to Lisbon'), 'trip'); assert.equal(id('Chemistry exam'), 'exam'); assert.equal(id('Dentist'), 'doctor'); assert.equal(id('Buy milk'), undefined); assert.equal(id('Brunch'), undefined); assert.equal(occasion([]), null);
  for (const t of ['birthday', 'wedding', 'trip', 'exam', 'dentist', 'race', 'concert', 'christmas']) for (const manner of ['silly', 'gentle', 'brief']) for (const l of occasion([t], [], manner).lines) assert.ok(l.includes(t) && !l.includes('{x}'), l);
  assert.match(occasion([], [{ title: 'Tokyo', days: 2 }]).lines[0], /^2 more sleeps until “Tokyo”/); assert.equal(occasion([], [{ title: 'Tokyo', days: 9 }]), null);
});
