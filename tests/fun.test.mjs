import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heatOf } from '../public/js/blend.js';
import { sameDay, fmt } from '../public/js/dates.js';
import { read } from '../public/js/talk.js';
import { TOPICS, GAMES, topics, placeIn } from '../public/js/smalltalk.js';

test('the same day some months ago, or nothing when that month is too short', () => {
  assert.equal(sameDay('2027-01-01', -1), '2026-12-01');
  assert.equal(sameDay('2027-01-01', -12), '2026-01-01');
  assert.equal(sameDay('2027-03-31', -1), '');
  assert.equal(sameDay('2028-02-29', -12), '');
  assert.equal(sameDay('2028-03-29', -1), '2028-02-29');
});
test('kept date formats give the same words as fresh ones', () => {
  for (const o of [{ weekday: 'long' }, { day: 'numeric', month: 'short' }, { weekday: 'long' }]) assert.equal(fmt('2027-01-01', o), new Date('2027-01-01T00:00:00Z').toLocaleDateString(undefined, { ...o, timeZone: 'UTC' }));
});
test('every topic can be answered by button or in your own words', () => {
  assert.equal(new Set(TOPICS.map(t => t.id)).size, TOPICS.length);
  for (const t of [...TOPICS, ...topics(['Move to Hong Kong']).slice(0, 1), ...topics(['A new flat']).slice(0, 1)]) for (const a of t.asks) { assert.ok(a.q && a.picks.length >= 2 && a.any.length, a.q); for (const [label, reply] of a.picks) assert.ok(label && reply, a.q); }
  for (const [lost, won] of Object.entries(GAMES)) assert.notEqual(lost, won.toLowerCase());
});
test('asking to chat, play or cook is understood, and serious things still come first', () => {
  const ask = t => read(t, { now: '2027-01-01', things: [], levels: [] });
  for (const [say, id] of [['let’s chat', 'talk'], ['I’m bored', 'talk'], ['play a game', 'game'], ['rock paper scissors', 'game'], ['what can I cook?', 'cook']]) assert.equal(ask(say).id, id, say);
  assert.equal(ask('talk to me, I want to die').do, 'crisis');
  assert.notEqual(ask('call Sam to chat about the flat on Friday').id, 'talk');
  assert.notEqual(ask('board game night friday 7pm').id, 'game');
});

// Brightness as the eye measures it, for contrast.
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
test('day colours blend evenly in every theme, stay readable and are never blue', () => {
  const themes = [...readFileSync(new URL('../public/js/looks.js', import.meta.url), 'utf8').matchAll(/heat: \{ from: (-?\d+), to: (-?\d+), strong: ([\d.]+) \}/g)].map(m => ({ from: +m[1], to: +m[2], strong: +m[3] }));
  assert.equal(themes.length, 8);
  for (const heat of themes) for (const dark of [false, true]) {
    const l = heatOf({ heat }, dark).map(lum), text = l.map(x => Math.max((x + 0.05) / (0.011 + 0.05), 1.05 / (x + 0.05)));
    for (let i = 1; i < 5; i++) assert.ok(dark ? l[i] > l[i - 1] : l[i] < l[i - 1], 'one direction');
    assert.ok(Math.min(...text) >= 4.5, `text ${Math.min(...text).toFixed(2)} on ${JSON.stringify(heat)} dark ${dark}`);
    for (const hue of [heat.from, heat.to]) assert.ok(hue < 200 || hue > 300, 'blue');
  }
  assert.deepEqual(heatOf({ heat: ['#111111'] }, true), ['#111111']);
});

test('the moving topic comes only from your own goal', () => {
  for (const [title, place] of [['Move to Lisbon', 'Lisbon'], ['Moving to New York by 2028', 'New York'], ['Move to HK with Sam', 'HK'], ['Relocate to Cape Town in 2 years', 'Cape Town'], ['Live in Rome', 'Rome'], ['Oslo', 'Oslo'], ['Move out', ''], ['Move to a new house', ''], ['Find our own flat', '']]) assert.equal(placeIn(title), place, title);
  assert.deepEqual(topics([]), TOPICS);
  assert.ok(!/hong kong|lisbon|tram|ferry/i.test(JSON.stringify(TOPICS)), 'no place for someone with no move planned');
  assert.ok(JSON.stringify(topics(['Move to Hong Kong'])).includes('the ferry?'));
  const oslo = topics(['Move to Oslo'])[0];
  assert.equal(oslo.name, 'Oslo'); assert.ok(oslo.asks[0].q.includes('Oslo')); assert.ok(!/hong kong|ferry/i.test(JSON.stringify(oslo)));
});
