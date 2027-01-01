import test from 'node:test';
import assert from 'node:assert/strict';
import { model, phaseOn, periods, ovulation, usual, patterns, worthAsking, trackRecord } from '../public/js/cycle-math.js';
import { addDays, daysBetween } from '../public/js/dates.js';
import { schedule } from '../public/js/remind-plan.js';

const run = (start, lengths, bleed = 5) => { const out = []; let d = start; for (const n of [...lengths, 0]) { for (let i = 0; i < bleed; i++) out.push({ date: addDays(d, i), flow: 3 }); d = addDays(d, n); } return { days: out, last: d }; };
test('a steady cycle is forecast to the day, with every phase in order', () => {
  const { days, last } = run('2026-06-01', [28, 28, 28, 28, 28, 28]), m = model(days, {}, addDays(last, 7));
  assert.ok(Math.abs(daysBetween(addDays(last, 28), m.ahead[0].start)) <= 1); assert.ok(m.ahead[0].lo <= addDays(last, 28) && m.ahead[0].hi >= addDays(last, 28));
  const order = []; for (let i = 0; i < 28; i++) { const p = phaseOn(m, addDays(last, i)).phase; if (order.at(-1) !== p) order.push(p); }
  assert.deepEqual(order, ['period', 'follicular', 'ovulation', 'luteal']);
  for (let i = 0; i < 150; i++) assert.ok(phaseOn(m, addDays(last, i))?.phase, String(i));
  for (let i = 0; i < 168; i++) assert.ok(phaseOn(m, addDays('2026-06-01', i)).phase !== 'late');
  assert.equal(phaseOn(m, '2026-05-31'), null);
});
test('one period is enough to start, and nothing logged is not an error', () => {
  const m = model([{ date: '2027-01-01', flow: 3 }], {}, '2027-01-02');
  assert.equal(m.ahead[0].start, '2027-01-30'); assert.equal(phaseOn(m, '2027-01-02').phase, 'period');
  assert.equal(model([{ date: '2027-01-01', flow: 3 }], { length: 35 }, '2027-01-02').ahead[0].start > '2027-02-01', true);
  const none = model([], {}, '2027-01-02'); assert.deepEqual([none.now, none.ahead, phaseOn(none, '2027-01-02'), worthAsking(none)], [null, [], null, []]);
});
test('spotting, gaps and bleeding between periods are told apart', () => {
  const f = (d, flow, more) => ({ date: d, flow, ...more });
  const a = periods([f('2027-01-01', 3), f('2027-01-02', 2), f('2027-01-04', 2), f('2027-01-09', 1), f('2027-01-12', 2), f('2027-01-29', 4)]);
  assert.deepEqual([a.list.map(p => [p.start, p.length]), a.between.map(p => p.start)], [[['2027-01-01', 4], ['2027-01-29', 1]], ['2027-01-12']]);
  assert.equal(periods([f('2027-01-01', 3), f('2027-01-12', 2, { start: 'yes' })]).list.length, 2); assert.equal(periods([f('2027-01-01', 3), f('2027-01-29', 2, { start: 'no' })]).list.length, 1);
});
test('a forgotten period or one odd cycle does not spoil the forecast', () => {
  assert.ok(Math.abs(usual([28, 29, 28, 57, 28, 29]).length - 28.5) < 0.8); assert.ok(Math.abs(usual([30, 31, 30, 45, 30]).length - 30.3) < 0.8); assert.ok(usual([22, 36, 25, 40, 28]).spread > usual([30, 30, 31, 30, 30]).spread * 1.5);
});
test('ovulation is read from temperatures, in either unit, and from a test', () => {
  const t = [36.4, 36.45, 36.38, 36.42, 36.4, 36.44, 36.41, 36.7, 36.72, 36.75], day = i => addDays('2027-01-07', i);
  for (const conv of [x => x, x => (x * 9) / 5 + 32]) assert.deepEqual(ovulation(t.map((x, i) => ({ date: day(i), temp: conv(x).toFixed(2) })), '2027-01-01', '2027-02-10'), { date: '2027-01-13', how: 'temp' });
  assert.equal(ovulation(t.map((x, i) => ({ date: day(i), temp: i === 8 ? '36.40' : String(x) })), '2027-01-01', '2027-02-10'), null);
  const m = model([{ date: '2027-01-01', flow: 3 }, { date: '2027-01-20', test: 'yes' }], {}, '2027-01-22'); assert.deepEqual([m.now.seen.date, m.ahead[0].start], ['2027-01-21', '2027-02-03']);
});
test('late is said plainly, and very late stops guessing', () => {
  const { days, last } = run('2026-09-01', [28, 28, 28]), m = model(days, {}, addDays(last, 33));
  assert.ok(m.now.late >= 4 && m.now.late <= 5); assert.equal(phaseOn(m, m.today).phase, 'late'); assert.ok(m.ahead[0].lo >= m.today || m.ahead[0].lo === m.ahead[0].start);
  const far = model(days, {}, addDays(last, 95)); assert.deepEqual([far.ahead, far.now.stop], [[], true]); assert.match(worthAsking(far).join(), /90 days/);
});
test('patterns need three cycles, and only unusual things are flagged', () => {
  const { days, last } = run('2026-06-01', [28, 28, 28, 28]); let d = '2026-06-01'; for (let i = 0; i < 4; i++) { d = addDays(d, 28); days.push({ date: addDays(d, -2), feel: ['Headache'] }); }
  const m = model(days, {}, addDays(last, 3)); assert.deepEqual(patterns(m, days).map(p => [p.text, p.n]), [['Headache in the five days before your period', 4]]); assert.deepEqual(worthAsking(m), []);
  const odd = run('2026-06-01', [28, 28, 28, 28], 9); assert.match(worthAsking(model(odd.days, {}, addDays(odd.last, 12))).join(), /more than 7 days/);
});
test('reminders never mention periods by themselves', () => {
  const what = { plansOn: () => [], steps: [], rated: () => 1, studied: () => 1, trained: () => 1, checked: () => 1, done: () => 1, name: 'Bao', cycle: { period: ['2027-01-05'], fertile: ['2027-01-09'] } }, go = (saved, w = what) => schedule({ today: '2027-01-01', now: new Date(2027, 0, 1).getTime(), saved, what: w });
  assert.deepEqual(go({}), []); const l = go({ cycle: { on: true }, fertile: { on: true } }); assert.deepEqual(l.map(x => x.id), ['cycle:2027-01-04', 'fertile:2027-01-09']); assert.ok(!/period|fertile|cycle/i.test(l.map(x => x.title + x.body).join()));
  assert.deepEqual(go({ cycle: { on: true } }, { ...what, cycle: undefined }), []);
});
test('it reports honestly how close it would have been', () => {
  const at = l => { const { days, last } = run('2026-01-01', l); return trackRecord(model(days, {}, addDays(last, 3)), {}); };
  assert.deepEqual(at([28]), { n: 0, off: null }); const steady = at([28, 28, 28, 28, 28, 28]), wild = at([24, 36, 26, 38, 25, 35]); assert.ok(steady.off < 1); assert.ok(wild.off > 4); assert.equal(wild.n, 5);
});
