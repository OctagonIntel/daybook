import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, DOUGHS, baoArt, asText } from '../public/js/bao-art.js';
import { swing } from '../public/js/toss.js';

test('every face is complete, different, and made of his own dough', () => {
  const drawn = MOODS.map(mood => asText(baoArt({ mood })));
  assert.equal(new Set(drawn).size, MOODS.length);
  for (const made of Object.keys(DOUGHS)) for (const mood of MOODS) { const art = asText(baoArt({ mood, made })); assert.ok(!/DOUGH|EDGE|undefined|NaN/.test(art), `${mood} ${made}`); assert.ok(art.includes('class="eyes"') && art.includes('class="mouth"')); }
});
test('swinging makes him dizzy, carrying him somewhere does not', () => {
  const ride = (place, n = 130) => { const s = {}; let most = 0; for (let i = 0; i < n; i++) { const [x, y] = place(i * 16); most = Math.max(most, swing(s, x, y, i * 16)); } return [most, s]; };
  assert.equal(ride(t => [200 + t * 0.3, 400 - t * 0.2])[0], 0);
  assert.equal(ride(t => [200 + 60 * Math.sin(t / 900), 400])[0], 0);
  assert.equal(ride(t => [200 + 90 * Math.cos(t / 70), 400 + 90 * Math.sin(t / 70)])[0], 2);
  assert.equal(ride(t => [200 + 110 * Math.sin(t / 75), 400])[0], 2);
  const [, s] = ride(t => [200 + 90 * Math.cos(t / 70), 400 + 90 * Math.sin(t / 70)]);
  assert.equal(swing(s, s.x + 12, s.y, s.t + 6000), 0);
});
