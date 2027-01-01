import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { database } from './stand-in.mjs';
import { readCopy, compare, bin, wipe } from '../public/js/safekeeping.js';
import { discreet } from '../public/js/remind-plan.js';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', db = await database([A, B]), as = db.as;
const push = (uid, ops) => as('authenticated', uid, 'select public.apply_ops($1)', [JSON.stringify(ops)]);
test('a stranger who got in could not read, delete, reassign or reach past the app', async () => {
  await push(A, [{ id: 'x', patch: { note: 'mine' } }]);
  const no = (sql, role = 'authenticated', uid = B) => assert.rejects(as(role, uid, sql), /permission denied|cannot (delete from|update) view/, sql);
  await no('delete from public.records'); await no('truncate sealed.records'); await no('select * from sealed.records'); await no('select * from vault.decrypted_secrets'); await no('select * from reminders.keys'); await no('select * from reminders.waiting'); await no('select reminders.send_due()'); await assert.rejects(as('authenticated', B, 'drop view public.records'), /must be owner/); await no('drop table sealed.records');
  for (const f of [`public.reminder_key()`, `public.reminder_list('[]')`, `public.reminder_device_off('x')`, `public.apply_ops('[]')`]) await no(`select ${f}`, 'anon', '');
  await push(B, [{ id: 'mine', patch: {} }]);
  await no(`update public.records set user_id = '${A}' where id = 'mine'`);
  assert.equal((await as('authenticated', B, `select * from public.records where data::text like '%mine%'`)).length, 0);
});
test('text that looks like an attack is stored as plain text', async () => {
  const nasty = `'); drop table public.records; -- <img src=x onerror=alert(1)>`;
  await push(A, [{ id: nasty, patch: { title: nasty } }]);
  assert.equal((await as('authenticated', A, 'select data from public.records where id = $1', [nasty]))[0].data.title, nasty);
  await assert.rejects(push(A, [{ id: 'big', patch: { t: 'x'.repeat(100001) } }]));
  await assert.rejects(push(A, Array.from({ length: 501 }, (_, i) => ({ id: 'n' + i, patch: {} }))), /Invalid changes/);
});
test('the page never turns text into code, and only its own scripts may run', () => {
  const pub = new URL('../public/', import.meta.url), files = ['js', 'js/modules'].flatMap(d => readdirSync(new URL(d, pub)).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`));
  for (const f of files) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(readFileSync(new URL(f, pub), 'utf8')), f);
  const html = readFileSync(new URL('index.html', pub), 'utf8');
  assert.match(html, /default-src 'self'/); assert.ok(!/unsafe-/.test(html)); assert.match(html, /require-trusted-types-for 'script'/);
});
test('no secret keys in any published or shared file', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.name === 'node_modules' || (e.name.startsWith('.') && e.name !== '.github') ? [] : e.isDirectory() ? walk(new URL(e.name + '/', d)) : /\.(png)$/.test(e.name) ? [] : [new URL(e.name, d)]));
  for (const f of walk(new URL('../', import.meta.url))) assert.ok(!/sb_secret_\w{8}|eyJ[\w-]{20,}\.[\w-]{10,}|gh[pousr]_\w{20}|BEGIN [A-Z ]*PRIVATE KEY/.test(readFileSync(f, 'utf8')), f.pathname);
});
test('a copy restores what was lost and leaves newer things alone', () => {
  const now = { a: { id: 'a', type: 'plan', title: 'Changed' }, b: { id: 'b', type: 'plan', title: 'Gone', deleted: true }, same: { id: 'same', type: 'plan', title: 'Same' }, newer: { id: 'newer', type: 'plan', title: 'New' } };
  const copy = readCopy(JSON.stringify({ exported: '2027-01-01T10:00:00Z', records: [{ id: 'a', type: 'plan', title: 'First' }, { id: 'b', type: 'plan', title: 'Gone' }, { id: 'c', type: 'plan', title: 'Lost' }, { id: 'same', type: 'plan', title: 'Same' }, { id: 'newer', type: 'plan', deleted: true }, { id: '__proto__', type: 'plan' }, { id: 5 }, null] }));
  assert.equal(copy.skipped, 3);
  const { add, change } = compare(copy.records, id => now[id]);
  assert.deepEqual(add.map(o => o.id), ['b', 'c']); assert.deepEqual(change, [{ id: 'a', patch: { type: 'plan', title: 'First' } }]);
  for (const bad of ['', '{}', '[]', '{"records":[]}', '{"records":"x"}']) assert.throws(() => readCopy(bad), /copy/);
});
test('deleted things wait in the bin together, and emptying it leaves no words behind', () => {
  const l = [{ id: 's', type: 'step', title: 'Step', deleted: true, binned: '2027-01-02' }, { id: 'g', type: 'journey', title: 'Goal', deleted: true, binned: '2027-01-02' }, { id: 'p', type: 'plan', title: 'Old', deleted: true }, { id: 'q', type: 'plan', title: 'Here' }, { id: 'f', type: 'fact', deleted: true, said: '' }];
  assert.deepEqual(bin(l).map(g => [g.name, g.ids.length]), [['Goal', 2], ['Old', 1]]);
  assert.deepEqual(wipe(['g'], id => l.find(r => r.id === id)), [{ id: 'g', patch: { title: '', binned: '' } }]);
});
test('hidden details really are hidden', () => {
  for (const id of ['plan:a:2027-01-01', 'morning:2027-01-01', 'step:b']) { const n = discreet({ id, at: 'x', title: 'Clinic', body: 'Clinic at 3', view: 'calendar' }); assert.ok(!/Clinic/.test(n.title + n.body)); assert.equal(n.id, id); }
});
test('a tampered theme cannot put a web address in a colour', async () => {
  const src = readFileSync(new URL('../public/js/looks.js', import.meta.url), 'utf8'), code = src.slice(src.indexOf('const HEX'), src.indexOf('export const theme')).replace('export ', '');
  const safe = new Function(code + 'return safeOwn')(), base = { hue: 60, tint: 0.01, accent: '#9a5f4c', heat: { from: 1, to: 2, strong: 0.1 } };
  assert.deepEqual(safe({ hue: '0) url(x)', tint: 'x', accent: 'url(https://e.example)', heat: ['url(x)', 1, 2, 3, 4] }, base), base);
  assert.equal(safe({ accent: '#336655' }, base).accent, '#336655');
});
