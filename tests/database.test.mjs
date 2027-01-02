import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './stand-in.mjs';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
const { as, pg } = await database([A, B]);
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
  await assert.rejects(as('authenticated', B, 'insert into public.records values ($1, $2, $3, 1)', [A, 'z', '{}']), /permission denied|cannot insert into view/);
  await assert.rejects(as('authenticated', B, `update public.records set data = '{}' where user_id = $1`, [A]), /permission denied|cannot update view/);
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
test('with two-step sign-in on, a password alone opens and changes nothing', async () => {
  const strong = sql => as('authenticated', A, sql, [], 'aal2'), weak = sql => as('authenticated', A, sql, []), before = (await rows(A)).length;
  await pg.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'unverified')`, [A]); assert.equal((await rows(A)).length, before, 'a half-finished setup locks nobody out');
  await pg.query(`update auth.mfa_factors set status = 'verified' where user_id = $1`, [A]);
  assert.equal((await rows(A)).length, 0); await assert.rejects(push(A, [{ id: 'x', patch: { b: 0 } }]), /Not signed in/);
  for (const call of ['share_view()', `share_me('Me', 'happy')`, 'share_invite()', `reminder_list('[]')`, 'reminder_key()']) await assert.rejects(weak(`select public.${call}`), /Not signed in/, call);
  assert.equal((await strong('select id from public.records')).length, before); await strong(`select public.apply_ops('[{"id":"x","patch":{"b":5}}]')`);
  assert.ok((await rows(B)).length > 0, 'other people are not affected'); await pg.query('delete from auth.mfa_factors'); assert.equal((await rows(A)).find(r => r.id === 'x').data.b, 5);
});
