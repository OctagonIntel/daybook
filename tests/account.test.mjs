import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './stand-in.mjs';

const id = n => `00000000-0000-0000-0000-0000000000${n}`, [A, B, C, D] = ['0a', '0b', '0c', '0d'].map(id), NOTE = id('11'), THEIRS = id('12'), P1 = 'pic:' + 'a1'.repeat(10), P2 = 'pic:' + 'b2'.repeat(10);
const { as, pg } = await database([A, B, C, D]);
const secs = ago => Math.floor(Date.now() / 1000) - ago, just = (...how) => ({ amr: how.map(method => ({ method, timestamp: secs(5) })) });
const call = async (uid, sql, params = [], more = {}, aal = 'aal1') => Object.values((await as('authenticated', uid, `select public.${sql} v`, params, aal, more))[0])[0];
const save = (uid, ...ops) => call(uid, 'apply_ops($1)', [JSON.stringify(ops)]), rows = uid => as('authenticated', uid, 'select id, data, rev from public.records order by rev'), see = uid => call(uid, 'share_view()');
const pic = (uid, thing, pid, picture) => call(uid, 'share_picture($1, $2, $3)', [thing, pid, JSON.stringify(picture)]), pics = (uid, thing, ids) => call(uid, 'share_pictures($1, $2)', [thing, JSON.stringify(ids)]);
const PHOTO = { data: 'data:image/webp;base64,AAAA', w: 4, h: 3 }, DRAWN = { strokes: true, data: '{"w":1,"h":1,"strokes":[]}' };
for (const [u, n] of [[A, 'Ana'], [B, 'Ben'], [C, 'Cy']]) await call(u, 'share_me($1, $2)', [n, 'happy']);
await call(B, 'share_join($1)', [(await call(A, 'share_invite(true)')).code]); const link = (await see(A)).people[0].id; await call(A, 'share_answer($1, true)', [link]);
await call(A, `share_save($1, 'note', 'Trip', $2, 0)`, [NOTE, P1 + P2]);

test('pictures reach the people a note is shared with, and nobody else', async () => {
  await pic(A, NOTE, P1, PHOTO); await pic(A, NOTE, P2, DRAWN); await pic(A, NOTE, P1, { ...PHOTO, data: PHOTO.data + 'BBBB' }); // a picture never changes
  await assert.rejects(pics(B, NOTE, [P1]), /Not found/); await assert.rejects(pic(B, NOTE, 'pic:' + 'c3'.repeat(10), PHOTO), /Not found/);
  await call(A, 'share_with($1, $2)', [NOTE, JSON.stringify([link])]);
  assert.deepEqual((await see(B)).things[0].pics, [P1, P2]); assert.deepEqual((await pics(B, NOTE, [P1]))[0], { id: P1, strokes: false, ...PHOTO });
  assert.equal((await pics(B, NOTE, [P2]))[0].strokes, true); await assert.rejects(pics(C, NOTE, [P1]), /Not found/);
  for (const bad of [{ data: 'data:image/svg+xml;base64,AAAA' }, { data: 'https://example.com/x.png' }, { data: '' }, {}, { strokes: true, data: 'x' }, { data: 'data:image/webp;base64,' + 'A'.repeat(95000) }]) await assert.rejects(pic(B, NOTE, 'pic:' + 'd4'.repeat(10), bad), /can’t be shared/);
  await assert.rejects(pic(B, NOTE, 'nonsense', PHOTO), /check constraint/);
  assert.equal((await pg.query(`select count(*)::int n from sharing.pics x where convert_from(convert_to(x::text, 'UTF8'), 'UTF8') ~ 'image|strokes'`)).rows[0].n, 0);
});
test('a picture taken out of a note is gone, but not when the save came too late', async () => {
  assert.equal(await call(B, `share_save($1, 'note', 'Trip', '', 9)`, [NOTE]), 0); assert.equal((await see(A)).things[0].pics.length, 2);
  await call(B, `share_save($1, 'note', 'Trip', $2, 1)`, [NOTE, P2]); assert.deepEqual((await see(A)).things[0].pics, [P2]);
});
test('a shared note has room for 60 pictures', async () => {
  const big = id('13'); await call(C, `share_save($1, 'note', 'Album', '', 0)`, [big]);
  await pg.query(`insert into sharing.pics select $1, 'pic:' || lpad(to_hex(i), 20, '0'), '\\x00' from generate_series(1, 60) i`, [big]);
  await assert.rejects(pic(C, big, P1, PHOTO), /most pictures one/);
});

test('deleting and erasing need the password from just now', async () => {
  await save(A, { id: 'day:2027-01-02', patch: { type: 'day', rating: 4, note: 'Tea' } });
  for (const what of ['account_delete()', 'account_empty()']) {
    await assert.rejects(call(A, what), /password again/); await assert.rejects(call(A, what, [], { amr: [{ method: 'password', timestamp: secs(700) }] }), /password again/);
    await assert.rejects(call(A, what, [], just('otp')), /password again/); await assert.rejects(call(A, what, [], { amr: 'password' }), /password again/); await assert.rejects(call('', what, [], just('password')), /Not signed in/);
  }
  assert.equal((await rows(A)).length, 1);
});
test('with two-step sign-in on, a password alone can’t delete anything', async () => {
  await pg.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [D]);
  await assert.rejects(call(D, 'account_delete()', [], just('password')), /Not signed in/); await assert.rejects(call(D, 'account_view()', [], just('password')), /Not signed in/);
  await call(D, 'account_view()', [], just('password', 'totp'), 'aal2');
});
test('erasing everything blanks every entry, tells other devices, and leaves others alone', async () => {
  await save(B, { id: 'x', patch: { type: 'plan', title: 'Ben’s own' } }); await call(B, `share_save($1, 'note', 'From Ben', '', 0)`, [THEIRS]); await call(B, 'share_with($1, $2)', [THEIRS, JSON.stringify([link])]);
  await call(A, 'reminder_list($1)', [JSON.stringify([{ id: 'p', title: 't', body: 'b', view: 'calendar', at: new Date(Date.now() + 9e5).toISOString() }])]);
  const before = (await rows(A))[0].rev; assert.equal((await see(A)).things.length, 2);
  await call(A, 'account_empty()', [], just('password'));
  const [r] = await rows(A); assert.equal(r.id, 'day:2027-01-02'); assert.deepEqual(r.data, {}); assert.ok(r.rev > before);
  const a = await see(A), b = await see(B); assert.deepEqual([a.me, a.people, a.things], [null, [], []]); assert.deepEqual(b.things.map(t => t.title), ['From Ben']); assert.deepEqual(b.people, []);
  assert.equal((await rows(B))[0].data.title, 'Ben’s own'); assert.equal((await pg.query('select count(*)::int n from reminders.waiting where user_id = $1', [A])).rows[0].n, 0);
  await save(A, { id: 'day:2027-01-02', patch: { type: 'day', rating: 2 } }); assert.deepEqual((await rows(A))[0].data, { type: 'day', rating: 2 });
});
test('you see your own devices and can sign out one of them', async () => {
  for (const [who, agent] of [[A, 'Phone'], [A, 'Laptop'], [B, 'Ben’s']]) await pg.query('insert into auth.sessions (user_id, user_agent) values ($1, $2)', [who, agent]);
  await pg.query(`insert into auth.sessions (user_id, user_agent, not_after) values ($1, 'Old', now() - interval '1 day')`, [A]);
  const all = (await pg.query('select id, user_agent a from auth.sessions')).rows, of = a => all.find(s => s.a === a).id;
  const view = await call(A, 'account_view()', [], { session_id: of('Phone') });
  assert.deepEqual(view.devices.map(d => [d.what, d.here]).sort(), [['Laptop', false], ['Phone', true]]); assert.equal(view.spare, false);
  await call(A, 'account_device_out($1)', [of('Ben’s')]); await call(A, 'account_device_out($1)', [of('Laptop')]);
  assert.deepEqual((await pg.query('select user_agent a from auth.sessions order by 1')).rows.map(r => r.a), ['Ben’s', 'Old', 'Phone']);
});
test('a spare code opens an account once, needs the password too, and can’t be guessed', async () => {
  const both = just('password', 'totp'), use = (uid, code, more = just('password')) => call(uid, 'account_use_spare($1)', [code], more);
  await assert.rejects(call(D, 'account_spare()', [], just('password'), 'aal2'), /authenticator/); await assert.rejects(call(D, 'account_spare()', [], both), /Not signed in/);
  const first = await call(D, 'account_spare()', [], both, 'aal2'), code = await call(D, 'account_spare()', [], both, 'aal2'); assert.match(code, /^[A-HJ-NP-Z2-9]{12}$/);
  assert.equal((await call(D, 'account_view()', [], both, 'aal2')).spare, true); assert.ok(!JSON.stringify((await pg.query(`select encode(code, 'escape') c from account.spare`)).rows).includes(code));
  await assert.rejects(use(D, code, {}), /password again/); assert.equal(await use(D, first), 'wrong'); assert.equal(await use(C, code), 'wrong');
  assert.equal(await use(D, `${code.slice(0, 4).toLowerCase()}-${code.slice(4, 8)} ${code.slice(8)}`), 'ok');
  assert.equal((await pg.query('select count(*)::int n from auth.mfa_factors where user_id = $1', [D])).rows[0].n, 0); await call(D, 'account_view()');
  for (let i = 0; i < 3; i++) assert.equal(await use(D, code), 'wrong'); assert.equal(await use(D, code), 'slow');
});
test('deleting an account leaves nothing of it behind', async () => {
  await save(D, { id: 'diary', patch: { note: 'private' } }); await call(D, 'share_me($1, $2)', ['Di', 'nap']); await call(D, `share_save($1, 'note', 'Mine', '', 0)`, [id('14')]); await pic(D, id('14'), P1, PHOTO);
  await call(D, 'account_delete()', [], just('password'));
  const tables = (await pg.query(`select format('%I.%I', table_schema, table_name) t, column_name c from information_schema.columns where column_name in ('user_id', 'owner', 'host', 'guest') and table_schema in ('sealed', 'reminders', 'sharing', 'account', 'auth') and table_name <> 'looks'`)).rows; assert.ok(tables.length > 14);
  for (const { t, c } of tables) assert.equal((await pg.query(`select count(*)::int n from ${t} where ${c} = $1`, [D])).rows[0].n, 0, t);
  assert.equal((await pg.query('select count(*)::int n from sharing.pics where thing = $1', [id('14')])).rows[0].n, 0); assert.equal((await rows(B)).length, 1);
  await assert.rejects(save(D, { id: 'ghost', patch: {} }), /foreign key/); // its last pass can't write anything any more
});
test('visitors get nowhere, and the tables can’t be reached', async () => {
  const fns = (await pg.query(`select p.oid::regprocedure::text f, p.prosecdef d, p.proconfig::text c from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'account\\_%'`)).rows; assert.equal(fns.length, 6);
  for (const { f, d, c } of fns) { assert.ok(d && /search_path/.test(c), f); assert.equal((await pg.query(`select has_function_privilege('anon', '${f}', 'execute') x`)).rows[0].x, false, f); }
  for (const t of ['account.spare', 'account.tries', 'sharing.pics']) for (const role of ['authenticated', 'anon']) await assert.rejects(as(role, A, `select * from ${t}`), /permission denied/);
});
