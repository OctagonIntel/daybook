import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Only this one rule, lifted out so the test needs no browser.
const source = readFileSync(new URL('../public/js/welcome.js', import.meta.url), 'utf8'), isFirst = new Function(`return ${source.match(/export const isFirst = (.*);/)[1]}`)();
test('the welcome is only for an empty book, and only once', () => {
  assert.equal(isFirst([], 'online', {}), true);
  assert.equal(isFirst([{ type: 'settings' }], 'online', {}), true); // closed halfway
  assert.equal(isFirst([{ type: 'settings' }], 'online', { welcomed: true }), false);
  assert.equal(isFirst([{ type: 'settings' }, { type: 'day' }], 'online', {}), false);
  assert.equal(isFirst([{ type: 'note', deleted: true }], 'online', {}), false); // emptied on purpose, not new
  for (const state of ['connecting', 'offline', 'error', 'locked', 'setup']) assert.equal(isFirst([], state, {}), false, state);
});
test('after erasing everything the welcome is there again', () => {
  assert.equal(isFirst([{ id: 'day:1' }, { id: 'settings', type: 'settings' }], 'online', {}), true); assert.equal(isFirst([{ id: 'a', type: 'plan' }], 'online', {}), false);
});
