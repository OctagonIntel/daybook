import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './stand-in.mjs';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
const { as } = await database([A, B]);
const push = (uid, ops, role = 'authenticated') => as(role, uid, 'select public.apply_ops($1)', [JSON.stringify(ops)]);
const rows = (uid, role = 'authenticated') => as(role, uid, 'select id, data, rev from public.records order by rev');

test('changes merge field by field, in order', async () => {
  await push(A, [{ id: 'x', patch: { a: 1, b: 1 } }, { id: 'y', patch: {} }, { id: 'x', patch: { b: 2 } }]);
  const r = await rows(A);
  assert.deepEqual(r.map(x => x.id), ['y', 'x']);
  assert.deepEqual(r[1].data, { a: 1, b: 2 });
});
test('users cannot see or overwrite each other', async () => {
  assert.equal((await rows(B)).length, 0);
  await push(B, [{ id: 'x', patch: { b: 9 } }]);
  assert.deepEqual((await rows(B))[0].data, { b: 9 });
  assert.equal((await rows(A)).find(r => r.id === 'x').data.b, 2);
  await assert.rejects(as('authenticated', B, 'insert into public.records values ($1, $2, $3, 1)', [A, 'z', '{}']), /row-level security/);
  await as('authenticated', B, `update public.records set data = '{}' where user_id = $1`, [A]);
  assert.equal((await rows(A)).find(r => r.id === 'x').data.a, 1);
});
test('signed-out visitors get nothing', async () => {
  await assert.rejects(rows('', 'anon'), /permission denied/);
  await assert.rejects(push('', [], 'anon'), /permission denied/);
  await assert.rejects(push('', []), /Not signed in/);
});
test('bad changes are refused as a whole', async () => {
  const before = (await rows(A)).length;
  await assert.rejects(push(A, [{ id: 'ok', patch: {} }, { id: 'bad', patch: [1] }]));
  await assert.rejects(push(A, [{ patch: {} }]));
  assert.equal((await rows(A)).length, before);
});
test('photo files are private to their owner', async () => {
  const add = (uid, role, name) => as(role, uid, "insert into storage.objects values ('vault', $1)", [name]);
  const list = (uid, role = 'authenticated') => as(role, uid, 'select name from storage.objects');
  await add(A, 'authenticated', `${A}/one`);
  assert.equal((await list(A)).length, 1);
  assert.equal((await list(B)).length, 0);
  assert.equal((await list('', 'anon')).length, 0);
  await assert.rejects(add(B, 'authenticated', `${A}/two`), /row-level security/);
  await assert.rejects(add('', 'anon', `${A}/two`), /row-level security/);
  await as('authenticated', B, 'delete from storage.objects');
  assert.equal((await list(A)).length, 1);
});
