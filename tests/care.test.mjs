import test from 'node:test';
import assert from 'node:assert/strict';
import { dueMeds, symptomCounts } from '../public/js/care.js';
import { readPlan, writePlan } from '../public/js/plan-share.js';
import { lockCopy, openCopy, isLocked, readCopy, fromShared, compare, bin } from '../public/js/safekeeping.js';
import { schedule } from '../public/js/remind-plan.js';
import { plainNote } from '../public/js/note-doc.js';

const ID = '00000000-0000-4000-8000-00000000000';
test('medicine counts from when it was added until it was stopped', () => {
  const meds = [{ name: 'B', when: 'daily', time: '09:00', from: '2027-01-02' }, { name: 'A', when: 'needed', from: '2027-01-01' }, { name: 'Old', when: 'daily', from: '2026-01-01', until: '2027-01-02' }], names = d => dueMeds(meds, d).map(m => m.name);
  assert.deepEqual(names('2027-01-01'), ['Old', 'A']); assert.deepEqual(names('2027-01-02'), ['B', 'A']); assert.deepEqual(names('2025-01-01'), []);
});
test('symptoms are counted over thirty days', () => {
  const r = symptomCounts([{ date: '2027-01-30', symptoms: ['Headache', 'Cough'] }, { date: '2027-01-10', symptoms: ['Headache'] }, { date: '2026-12-31', symptoms: ['Cough'] }, { date: '2027-01-11' }], '2027-01-30');
  assert.deepEqual(r.map(x => [x.name, x.n, x.ago]), [['Headache', 2, 0], ['Cough', 1, 0]]);
});
test('a medicine reminder never says what it is for, and a taken one stays quiet', () => {
  const what = { plansOn: () => [], done: () => false, steps: [], rated: () => true, studied: () => true, trained: () => true, checked: () => true, name: 'Bao', meds: d => (d === '2027-01-02' ? [{ name: 'Secretol', time: '09:00' }, { name: 'Other', time: '09:00' }] : []) }, at = { today: '2027-01-01', now: new Date(2027, 0, 1, 12).getTime(), what };
  const on = schedule({ ...at, saved: { meds: { on: true } } }).filter(n => n.id.startsWith('meds')); assert.equal(on.length, 1); assert.ok(!/Secretol|Other|edicine/.test(JSON.stringify(on)));
  assert.equal(schedule({ ...at, saved: {} }).filter(n => n.id.startsWith('meds')).length, 0);
});
test('a shared plan from someone else is only taken when it is well formed', () => {
  const p = { date: '2027-02-28', time: '19:30', repeat: 'weekly', skip: ['2027-03-07'] }, plain = { end: '', days: 1, every: 1, on: [], nth: false, stop: '', times: 0 }; assert.deepEqual(readPlan(writePlan(p)), { ...plain, ...p });
  for (const bad of ['', 'x', 'null', '[]', '{"date":"2027-02-30"}', '{"date":"2027-13-01"}', '{"date":5}']) assert.equal(readPlan(bad), null, bad);
  assert.deepEqual(readPlan('{"date":"2027-01-01","time":"99:99","repeat":"constructor","skip":["x",4,"2027-01-02"]}'), { ...plain, date: '2027-01-01', time: '', repeat: '', skip: [] }); // nothing to skip when it doesn't come round
});
test('a copy with a password opens only with that password, and only unchanged', async () => {
  const text = JSON.stringify({ records: [{ id: 'a', type: 'plan', title: 'Dentist – é' }] }), file = await lockCopy(text, 'long enough');
  assert.ok(isLocked(file) && !isLocked(text) && !isLocked('{')); assert.ok(!file.includes('Dentist')); assert.equal(await openCopy(file, 'long enough'), text);
  await assert.rejects(openCopy(file, 'long enougH'), /password/); const f = JSON.parse(file); f.data = (f.data[0] === 'A' ? 'B' : 'A') + f.data.slice(1); await assert.rejects(openCopy(JSON.stringify(f), 'long enough'), /password/);
  f.rounds = 1e12; await assert.rejects(openCopy(JSON.stringify(f), 'long enough'), /Little Dumpling copy/);
});
test('shared things in a copy come back as your own, unless they are still shared', () => {
  const shared = [{ id: ID + '1', kind: 'list', title: 'Market', entries: [{ text: 'Eggs', got: true }, { text: 'Rice' }] }, { id: ID + '2', kind: 'note', title: 'N', body: 'words' }, { id: ID + '3', kind: 'plan', title: 'Dinner', body: writePlan({ date: '2027-01-09', time: '19:00' }) }, { id: 'bad', kind: 'note' }, null, { id: ID + '4', kind: 'plan', title: 'x', body: '{}' }];
  const r = fromShared(shared, id => id === ID + '2'); assert.deepEqual(r.map(x => [x.type, x.title]), [['note', 'Market'], ['plan', 'Dinner']]); assert.equal(plainNote(r[0].body), '☑ Eggs\n☐ Rice');
  const copy = readCopy(JSON.stringify({ records: [{ id: 'a', type: 'plan', title: 'A' }, 5], shared })); assert.equal(copy.records.length, 4); assert.equal(copy.skipped, 1);
});
test('a plan that became shared is not brought back twice, and deleted notes wait in the bin', () => {
  const moved = { id: 'plan:1', type: 'plan', title: 'Dinner', deleted: true, moved: 'sh:x' }; assert.deepEqual(compare([{ id: 'plan:1', type: 'plan', title: 'Dinner' }], () => moved), { add: [], change: [] });
  assert.deepEqual(bin([moved, { id: 'note:1', type: 'note', title: '', body: 'first line\nmore', deleted: true, binned: 'z' }]).map(g => [g.kind, g.name]), [['Note', 'first line']]);
});
