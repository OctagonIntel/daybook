import test from 'node:test';
import assert from 'node:assert/strict';
import { read, when, clock, find, level, block, LINES } from '../public/js/talk.js';

const now = '2027-01-01'; // a Friday
const things = {
  steps: [{ id: 's1', title: 'Enrol and register for the exam', also: 'Get barista certified' }, { id: 's2', title: 'Update my CV and portfolio for Lisbon jobs', also: 'Move to Lisbon' }, { id: 's3', title: 'Study domains 1 and 2', also: 'Get barista certified' }],
  plans: [{ id: 'p1', title: 'Call the dentist' }], goals: [{ id: 'g1', title: 'Get barista certified' }, { id: 'g2', title: 'Move to Lisbon' }],
};
const r = t => read(t, { now, things });

test('dates in ordinary words', () => {
  const d = t => { const x = when(t, now); return x && [x.date, x.loose, x.rest]; };
  assert.deepEqual(d('gym tomorrow'), ['2027-01-02', false, 'gym']);
  assert.deepEqual(d('gym on tuesday'), ['2027-01-05', false, 'gym']);
  assert.deepEqual(d('friday'), ['2027-01-08', false, '']);
  assert.deepEqual(d('cv to next month'), ['2027-02-28', true, 'cv']);
  assert.deepEqual(d('exam in 3 weeks'), ['2027-01-22', false, 'exam']);
  assert.deepEqual(d('exam 15 march'), ['2027-03-15', false, 'exam']);
  assert.deepEqual(d('exam on march 3rd 2028'), ['2028-03-03', false, 'exam']);
  assert.deepEqual(d('trip in june'), ['2027-06-30', true, 'trip']);
  assert.deepEqual(d('pay on the 5th'), ['2027-01-05', false, 'pay']);
  assert.equal(d('31 february'), null);
  assert.equal(d('i may go'), null);
  assert.equal(d('i marched about'), null);
});
test('times', () => {
  assert.equal(clock('gym at 6pm').time, '18:00');
  assert.equal(clock('call at 9:30').time, '09:30');
  assert.equal(clock('tea at 5').time, '17:00');
  assert.equal(clock('lunch at noon').time, '12:00');
  assert.equal(clock('buy 12 eggs'), null);
  assert.equal(clock('at 99'), null);
});
test('asking for changes', () => {
  assert.deepEqual(r('Remind me to email Sam tomorrow at 9am'), { do: 'plan', title: 'Email Sam', date: '2027-01-02', time: '09:00', dated: true });
  assert.equal(r('I need to renew my passport').do, 'plan');
  assert.deepEqual(r('add Milk and eggs to my shopping list').items, ['Milk', 'Eggs']);
  assert.deepEqual(r("we're out of rice").items, ['Rice']);
  assert.equal(r('finished enrolling for the exam').item.id, 's1');
  assert.equal(r('I called the dentist').item.id, 'p1');
  assert.deepEqual([r('move my cv to next month').item.id, r('move my cv to next month').date], ['s2', '2027-02-28']);
  assert.equal(r('push portfollio back to february').item.id, 's2');
  assert.deepEqual(r('ran 30 min, hard'), { do: 'train', date: now, kind: 'Run', minutes: 30, effort: 3 });
  assert.equal(r('I walked for an hour').minutes, 60);
  assert.deepEqual([r('today was great').level, r('yesterday was rough').date], [5, '2026-12-31']);
  assert.equal(r('note: Felt calm after the walk').text, 'Felt calm after the walk');
  assert.equal(r('dark mode please').mode, 'dark');
  assert.deepEqual([r('start studying barista').do, r('start studying barista').goal.id], ['study', 'g1']);
  assert.equal(r('undo').do, 'undo');
});
test('questions', () => {
  const q = t => r(t).id;
  assert.equal(q("what's next?"), 'next'); assert.equal(q("what's on tomorrow?"), 'day'); assert.equal(q("how's my week going"), 'week');
  assert.equal(q('how much have I studied this week?'), 'study'); assert.equal(q('how long until lisbon?'), 'until'); assert.equal(r('how long until lisbon?').goal.id, 'g2');
  assert.equal(find('hong kong', [{ id: 'x', title: 'Trip to HK' }])[0].id, 'x');
  assert.equal(q('what can you do?'), 'help'); assert.equal(q('how many calories today'), 'food'); assert.equal(q('am I behind on anything?'), 'late');
});
test('feelings and small talk', () => {
  const q = t => r(t).id;
  assert.equal(q("I'm so tired"), 'tired'); assert.equal(q('feeling really overwhelmed'), 'panic'); assert.equal(q('are you an AI?'), 'ai'); assert.equal(q('tell me a joke'), 'joke');
  assert.equal(q('hi'), 'hello'); assert.equal(q('thank you!'), 'thanks'); assert.equal(q('fuck off'), 'rude');
  for (const t of ['I want to die', 'thinking about suicide', "i don't want to be here anymore"]) assert.equal(r(t).do, 'crisis');
});
test('anything else is admitted, never guessed', () => {
  for (const t of ['purple monkey dishwasher', 'asdfgh', '🦆', 'the mitochondria is the powerhouse of the cell', '<script>alert(1)</script>', '   ', '((((', 'x'.repeat(3000)]) { const got = r(t); assert.ok(['lost', 'chat'].includes(got.do), t + ' ' + JSON.stringify(got).slice(0, 80)); }
  assert.equal(r('finished the spaceship').item, undefined);
  assert.equal(find('the', things.steps).length, 0);
});
test('levels, blocks and lines', () => {
  assert.deepEqual(['not bad', 'not great', '4', 'pretty good', 'awful', '4/5', 'banana'].map(t => level(t)), [3, 2, 4, 4, 1, 4, 0]);
  assert.equal(level('a bit stormy', ['Stormy', '', '', '', '']), 1);
  assert.equal(block('work was crazy busy')[0], 'busy'); assert.equal(block('blorp'), undefined);
  for (const l of Object.values(LINES)) assert.ok(l.length >= 2 && l.every(x => x.length < 180));
});
test('the details of an event, in your own words', () => {
  const pick = s => { const { title, date, time, end, repeat, every, on, days, mins } = read(s, { now: '2027-01-01', things: {} }); return JSON.parse(JSON.stringify({ title, date, time: time || undefined, end, repeat, every, on, days, mins })); };
  assert.deepEqual(pick('Add gym every monday and wednesday at 6pm for an hour'), { title: 'Gym', date: '2027-01-04', time: '18:00', end: '19:00', repeat: 'weekly', on: [1, 3] });
  assert.deepEqual(pick('Add meeting with Sam tomorrow 3-5pm'), { title: 'Meeting with Sam', date: '2027-01-02', time: '15:00', end: '17:00' });
  assert.deepEqual(pick('Add Lisbon trip from 8 february to 12 february'), { title: 'Lisbon trip', date: '2027-02-08', days: 5 });
  assert.deepEqual(pick('Add camping 3-7 march'), { title: 'Camping', date: '2027-03-03', days: 5 });
  assert.deepEqual(pick('Add bins every other week on friday'), { title: 'Bins', date: '2027-01-08', repeat: 'weekly', every: 2 });
  assert.deepEqual(pick('Add dentist friday at 3'), { title: 'Dentist', date: '2027-01-08', time: '15:00' });
  assert.deepEqual(pick('Add lunch on monday 11:30 to 13:00'), { title: 'Lunch', date: '2027-01-04', time: '11:30', end: '13:00' });
  assert.deepEqual(pick('Add rent every month on 1 february'), { title: 'Rent', date: '2027-02-01', repeat: 'monthly' });
});
