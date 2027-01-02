import test from 'node:test';
import assert from 'node:assert/strict';
import * as e from '../public/js/plan-dates.js';
import { readPlan, writePlan } from '../public/js/plan-share.js';
import { range, addDays } from '../public/js/dates.js';

const all = (p, a, b) => range(a, b).filter(d => e.begins(p, d)), P = (date, repeat = '', more = {}) => e.tidyWhen({ date, repeat, ...more });
test('the old kinds still fall on the same days', () => {
  assert.deepEqual(all(P('2027-01-31', 'monthly'), '2027-01-01', '2027-05-31'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  assert.deepEqual(all({ date: '2027-01-01', repeat: 'weekly' }, '2027-01-01', '2027-01-20'), ['2027-01-01', '2027-01-08', '2027-01-15']);
  assert.deepEqual(all({ date: '2027-01-02', repeat: 'weekdays' }, '2027-01-01', '2027-01-06'), ['2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06']);
  assert.deepEqual(all({ date: '2027-01-02', skip: [] }, '2026-12-01', '2027-02-01'), ['2027-01-02']); assert.equal(all(P('2027-01-01', 'daily'), '2026-12-30', '2027-01-03').length, 3);
});
test('birthdays come back every year, also on 29 February', () => {
  assert.deepEqual(all(P('2024-02-29', 'yearly'), '2024-01-01', '2028-12-31'), ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  assert.equal(e.next(P('1990-06-05', 'yearly'), '2027-01-02'), '2027-06-05'); assert.equal(e.canTick(P('1990-06-05', 'yearly')), false); assert.equal(e.canTick(P('2027-01-01', 'weekly')), true);
});
test('every so many, chosen weekdays and the first Saturday', () => {
  assert.deepEqual(all(P('2027-01-04', 'weekly', { every: 2, on: [1, 3] }), '2027-01-01', '2027-02-05'), ['2027-01-04', '2027-01-06', '2027-01-18', '2027-01-20', '2027-02-01', '2027-02-03']);
  assert.deepEqual(all(P('2027-01-02', 'monthly', { nth: true }), '2027-01-01', '2027-04-30'), ['2027-01-02', '2027-02-06', '2027-03-06', '2027-04-03']);
  assert.deepEqual(all(P('2027-01-30', 'monthly', { nth: true }), '2027-01-01', '2027-03-31'), ['2027-01-30', '2027-02-27', '2027-03-27']); // the fifth, or the last
  assert.deepEqual(all(P('2027-01-01', 'daily', { every: 3 }), '2027-01-01', '2027-01-10'), ['2027-01-01', '2027-01-04', '2027-01-07', '2027-01-10']);
});
test('they stop on a date, or after so many', () => {
  for (const [p, n] of [[P('2027-01-01', 'daily', { times: 4 }), 4], [P('2027-01-06', 'weekly', { on: [1, 3], times: 5 }), 5], [P('2027-01-01', 'monthly', { times: 3, every: 2 }), 3], [P('2027-01-01', 'weekdays', { times: 7 }), 7], [P('2027-01-01', 'yearly', { times: 2 }), 2], [P('2027-01-01', 'weekly', { times: 1 }), 1]]) assert.equal(all(p, '2026-12-01', '2029-12-31').length, n, JSON.stringify(p));
  for (let start = 1; start < 8; start++) for (const on of [[], [0], [1, 3], [0, 2, 6]]) for (const every of [1, 3]) for (const times of [1, 2, 3, 8]) { const p = e.first(P(`2027-01-0${start}`, 'weekly', { on, every, times })); assert.equal(all(p, '2027-01-01', '2027-12-31').length, times, JSON.stringify(p)); }
  assert.deepEqual(all(P('2027-01-01', 'weekly', { stop: '2027-01-15' }), '2027-01-01', '2027-03-01').at(-1), '2027-01-15');
});
test('events that take up several days', () => {
  const trip = P('2027-01-30', '', { days: 7 }); assert.equal(e.began(trip, '2027-02-05'), '2027-01-30'); assert.equal(e.began(trip, '2027-02-06'), ''); assert.equal(e.began(trip, '2027-01-29'), '');
  const weekend = P('2027-01-02', 'monthly', { nth: true, days: 2 }); assert.equal(e.began(weekend, '2027-02-07'), '2027-02-06'); assert.equal(e.began(weekend, '2027-02-08'), '');
});
test('one day, or everything after it, goes its own way', () => {
  const p = P('2027-01-01', 'weekly', { times: 6 }), one = { ...p, ...e.without(p, '2027-01-15') }, rest = { ...p, ...e.upTo(p, '2027-01-22') };
  assert.equal(all(one, '2027-01-01', '2027-12-31').length, 5); assert.equal(all(rest, '2027-01-01', '2027-12-31').length, 3); assert.equal(e.timesLeft(p, '2027-01-22'), 3);
  // Nothing is lost or doubled when it's cut in two.
  const after = P('2027-01-22', 'weekly', { times: e.timesLeft(p, '2027-01-22') }); assert.deepEqual([...all(rest, '2027-01-01', '2027-12-31'), ...all(after, '2027-01-01', '2027-12-31')], all(p, '2027-01-01', '2027-12-31'));
});
test('moving all of them keeps the pattern', () => {
  const p = { ...P('2027-01-01', 'weekly'), skip: ['2027-01-08'] }, m = e.moveAll(p, '2027-01-15', P('2027-01-16', 'weekly')); assert.equal(m.date, '2027-01-02'); assert.deepEqual(m.skip, ['2027-01-09']);
  const two = P('2027-01-04', 'weekly', { on: [1, 3] }), x = e.moveAll(two, '2027-01-13', P('2027-01-14', 'weekly', { on: [1, 4] })); assert.deepEqual(all(x, '2027-01-01', '2027-01-15'), ['2027-01-04', '2027-01-07', '2027-01-11', '2027-01-14']);
  assert.equal(e.moveAll(p, '2027-01-15', P('2027-01-16')).date, '2027-01-16'); assert.equal(e.first(P('2027-01-01', 'weekly', { on: [1] })).date, '2027-01-04');
});
test('in words, and for Google', () => {
  assert.match(e.inWords(P('2027-01-04', 'weekly', { every: 2, on: [3, 1], times: 5 })), /^Every 2 weeks on .+ and .+, 5 times$/); assert.match(e.inWords(P('2027-01-02', 'monthly', { nth: true })), /first/); assert.equal(e.inWords(P('2027-01-02')), '');
  assert.equal(e.rule(P('2027-01-04', 'weekly', { every: 2, on: [1, 3], times: 5 })), 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5'); assert.equal(e.rule(P('2027-01-30', 'monthly', { nth: true })), 'RRULE:FREQ=MONTHLY;BYDAY=-1SA'); assert.match(e.rule(P('2027-01-01', 'weekdays', { stop: '2027-02-01' })), /BYDAY=MO,TU,WE,TH,FR;UNTIL=20270201/);
});
test('a shared event is checked, and a plain one is written as before', () => {
  assert.equal(writePlan({ date: '2027-01-02', time: '09:00', repeat: 'weekly' }), '{"date":"2027-01-02","time":"09:00","repeat":"weekly","skip":[]}');
  const p = P('2027-01-04', 'weekly', { every: 2, on: [1, 3], times: 5, days: 2, time: '22:00', end: '01:00' }); assert.deepEqual(readPlan(writePlan(p)), p);
  const odd = readPlan(JSON.stringify({ date: '2027-01-02', days: 1e9, every: -3, on: ['x', 9, 1], times: 1e9, repeat: 'weekly', stop: 'soon', skip: 'no', end: '<b>' })); assert.deepEqual([odd.days, odd.every, odd.on, odd.times, odd.stop, odd.skip, odd.end], [1, 1, [1], 0, '', [], '']);
  assert.equal(readPlan('{"date":"2027-02-30"}'), null); assert.equal(readPlan('nope'), null);
});
test('a busy calendar is still quick', () => { const t = performance.now(), ps = Array.from({ length: 300 }, (_, i) => P(addDays('2020-01-01', i), ['weekly', 'monthly', 'yearly', 'daily'][i % 4], { times: 900, every: 1 + (i % 3) })); for (const d of range('2027-01-01', '2027-02-11')) for (const p of ps) e.began(p, d); assert.ok(performance.now() - t < 1500); });
