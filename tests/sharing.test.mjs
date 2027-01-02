import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './stand-in.mjs';

const id = n => `00000000-0000-0000-0000-0000000000${n}`, [A, B, C, D] = ['0a', '0b', '0c', '0d'].map(id), NOTE = id('11'), LIST = id('12');
const { as, pg } = await database([A, B, C, D]);
const run = async (uid, name, ...args) => (await as('authenticated', uid, `select public.share_${name}(${args.map((_, i) => '$' + (i + 1)).join()}) v`, args))[0].v;
const see = uid => run(uid, 'view'), person = async (uid, name) => (await see(uid)).people.find(p => p.name === name), things = async uid => (await see(uid)).things.map(t => t.title);
const entries = (uid, ops) => run(uid, 'entries', JSON.stringify(ops)), share = (uid, thing, people) => run(uid, 'with', thing, JSON.stringify(people));
const connect = async (host, guest, name) => { assert.equal(await run(guest, 'join', (await run(host, 'invite', true)).code), 'asked'); await run(host, 'answer', (await person(host, name)).id, true); };
for (const [u, n] of [[A, 'Ana'], [B, 'Ben'], [C, 'Cy']]) await run(u, 'me', n, 'happy');

test('a code works once, is stored scrambled, and the person who made it has the last word', async () => {
  const { code } = await run(A, 'invite', true);
  assert.match(code, /^[A-HJ-NP-Z2-9]{10}$/); assert.ok(!JSON.stringify((await pg.query(`select encode(code, 'escape') c from sharing.invites`)).rows).includes(code));
  assert.equal(await run(A, 'join', code), 'own'); assert.equal(await run(D, 'join', code), 'name');
  assert.equal(await run(B, 'join', ` ${code.slice(0, 5).toLowerCase()}-${code.slice(5)} `), 'asked');
  assert.equal(await run(C, 'join', code), 'wrong');
  const asks = await person(A, 'Ben'), waits = await person(B, 'Ana');
  assert.equal(asks.state, 'asks'); assert.equal(waits.state, 'waiting');
  await run(B, 'answer', waits.id, true); await run(C, 'answer', waits.id, true); // neither the guest nor a stranger can say yes
  assert.equal((await person(A, 'Ben')).state, 'asks');
  await run(A, 'save', NOTE, 'note', 'Trip', 'Bring maps', 0); await share(A, NOTE, [asks.id]);
  assert.deepEqual(await things(B), []); // not agreed yet, so nothing gets through
  await run(A, 'answer', asks.id, true);
  assert.equal((await person(B, 'Ana')).state, 'on'); assert.deepEqual(await things(B), []);
});
test('only chosen things are shared, and only with the chosen person', async () => {
  await connect(A, C, 'Cy');
  await share(A, NOTE, [(await person(A, 'Ben')).id]);
  assert.deepEqual(await things(B), ['Trip']); assert.deepEqual(await things(C), []); assert.deepEqual(await things(D), []);
  const seen = JSON.stringify(await see(B)); for (const u of [A, B, C]) assert.ok(!seen.includes(u), 'account ids stay out of it');
  assert.ok(!seen.includes('Cy'));
  for (const f of [() => run(C, 'save', NOTE, 'note', 'Mine', '', 1), () => share(C, NOTE, []), () => share(B, NOTE, [])]) await assert.rejects(f(), /Not found/);
  assert.equal(await run(C, 'save', NOTE, 'note', 'Taken', '', 0), 0); // making one with the same id takes nothing over
  await run(C, 'leave', NOTE); assert.deepEqual(await things(A), ['Trip']);
  await share(B, NOTE, [(await person(B, 'Ana')).id]).catch(() => {}); assert.deepEqual((await see(A)).things[0].with, ['Ben']);
});
test('two people writing at once never overwrite each other', async () => {
  const { rev } = (await see(B)).things[0];
  assert.equal(await run(B, 'save', NOTE, 'note', 'Trip', 'Bring maps and tea', rev), rev + 1);
  assert.equal(await run(A, 'save', NOTE, 'note', 'Trip', 'Lost?', rev), 0);
  const t = (await see(A)).things[0]; assert.equal(t.body, 'Bring maps and tea'); assert.equal(t.edited, 'Ben');
});
test('a shared list takes items from both, and repeats or stray changes do no harm', async () => {
  await run(A, 'save', LIST, 'list', 'Groceries', '', 0); await share(A, LIST, [(await person(A, 'Ben')).id]);
  await entries(A, [{ thing: LIST, id: 'a', text: 'Milk' }]); await entries(B, [{ thing: LIST, id: 'b', text: 'Eggs' }, { thing: LIST, id: 'a', got: true }, { thing: LIST, id: 'b', text: 'Eggs' }]);
  await entries(C, [{ thing: LIST, id: 'c', text: 'Sneaky' }, { thing: LIST, id: 'a', gone: true }, { thing: id('99'), id: 'a', gone: true }]); await entries(B, [{ thing: NOTE, id: 'n', text: 'Not a list' }]);
  const t = (await see(A)).things.find(t => t.id === LIST); assert.deepEqual(t.entries, [{ id: 'a', text: 'Milk', got: true }, { id: 'b', text: 'Eggs', got: false }]);
  await entries(B, [{ thing: LIST, id: 'a', gone: true }]); assert.equal((await see(A)).things.find(t => t.id === LIST).entries.length, 1);
  await assert.rejects(entries(A, Array.from({ length: 201 }, () => ({}))), /Invalid changes/); await assert.rejects(entries(A, [{ thing: LIST, id: 'x', text: 'y'.repeat(201) }]));
});
test('nothing is sent again until something changes', async () => {
  const { tag } = await see(B); assert.equal(await run(B, 'view', tag), null);
  await entries(A, [{ thing: LIST, id: 'z', text: 'Rice' }]); assert.ok(await run(B, 'view', tag));
});
test('leaving and disconnecting take effect at once, both ways', async () => {
  await run(B, 'leave', LIST); assert.deepEqual(await things(B), ['Trip']); assert.equal((await things(A)).length, 2);
  await run(B, 'save', id('13'), 'note', 'From Ben', '', 0); await share(B, id('13'), [(await person(B, 'Ana')).id]); assert.equal((await things(A)).length, 3);
  await run(C, 'answer', (await person(A, 'Ben')).id, false); assert.ok(await person(A, 'Ben')); // not Cy's to end
  await run(B, 'answer', (await person(B, 'Ana')).id, false);
  assert.deepEqual(await things(B), ['From Ben']); assert.deepEqual((await things(A)).sort(), ['Groceries', 'Trip']); assert.equal(await person(A, 'Ben'), undefined);
  await assert.rejects(run(B, 'save', NOTE, 'note', 'x', 'x', 2), /Not found/);
});
test('guessing codes is cut short, and old codes stop working', async () => {
  const { code } = await run(A, 'invite', true);
  await pg.exec(`update sharing.invites set until = now() - interval '1 minute'; delete from sharing.tries`);
  assert.equal(await run(B, 'join', code), 'wrong');
  for (let i = 0; i < 9; i++) assert.equal(await run(B, 'join', 'GUESS' + i), 'wrong');
  assert.equal(await run(B, 'join', (await run(A, 'invite', true)).code), 'slow');
  const first = (await run(A, 'invite', true)).code; await run(A, 'invite', true); await pg.exec('delete from sharing.tries'); assert.equal(await run(B, 'join', first), 'wrong');
  const last = (await run(A, 'invite', true)).code; await run(A, 'invite', false); assert.equal(await run(B, 'join', last), 'wrong');
});
test('there is no way around the functions, and none for visitors', async () => {
  for (const t of ['people', 'invites', 'tries', 'links', 'things', 'members', 'entries']) for (const role of ['authenticated', 'anon']) await assert.rejects(as(role, B, `select * from sharing.${t}`), /permission denied/);
  await assert.rejects(as('authenticated', B, `select sharing.sees('${A}', '${NOTE}')`), /permission denied/);
  const fns = (await pg.query(`select p.oid::regprocedure::text f, p.prosecdef d, p.proconfig::text c from pg_proc p where p.proname like 'share\\_%'`)).rows;
  assert.equal(fns.length, 11);
  for (const { f, d, c } of fns) { assert.ok(d && /search_path/.test(c), f); assert.equal((await pg.query(`select has_function_privilege('anon', '${f}', 'execute') x`)).rows[0].x, false, f); }
  await assert.rejects(run('', 'view'), /Not signed in/);
  await as('authenticated', A, 'select public.apply_ops($1)', [JSON.stringify([{ id: 'diary', patch: { note: 'private' } }])]);
  assert.ok(!JSON.stringify(await see(C)).includes('private')); assert.equal((await as('authenticated', C, 'select * from public.records')).length, 0);
});
test('deleting an account takes what it shared with it', async () => {
  await share(A, NOTE, [(await person(A, 'Cy')).id]); assert.deepEqual(await things(C), ['Trip']);
  await pg.query('delete from auth.users where id = $1', [A]); assert.deepEqual(await things(C), []); assert.deepEqual((await see(C)).people, []);
});

test('plans can be shared, unknown kinds cannot, and longer notes fit', async () => {
  const fresh = await database([A, B]), run = (uid, sql, ...v) => fresh.as('authenticated', uid, sql, v), save = (id, kind, body) => run(A, 'select public.share_save($1, $2, $3, $4, 0) v', id, kind, 'Dinner', body);
  await run(A, `select public.share_me('Ana', 'happy')`);
  const id = n => `00000000-0000-0000-0000-00000000010${n}`;
  assert.equal((await save(id(1), 'plan', '{"date":"2027-01-09"}'))[0].v, 1); assert.equal((await save(id(2), 'note', 'x'.repeat(60000)))[0].v, 1);
  await assert.rejects(save(id(3), 'note', 'x'.repeat(60001)), /too long/); await assert.rejects(save(id(4), 'party', ''), /check constraint/);
  assert.equal((await run(B, 'select public.share_view() v'))[0].v.things.length, 0);
});
