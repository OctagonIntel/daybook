import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './stand-in.mjs';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', N = 1200, T = '00000000-0000-0000-0000-000000000011';
// How things were stored before they were scrambled.
const older = pg => pg.exec(`
  create table public.records (user_id uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null, data jsonb not null default '{}', rev bigint not null, primary key (user_id, id));
  create sequence public.records_rev; alter table public.records enable row level security; create policy "own rows" on public.records for all to authenticated using (auth.uid() = user_id);
  insert into public.records select '${A}', 'plan:secretplan' || i, jsonb_build_object('type', 'plan', 'title', 'Zebra – “é” ' || i, 'n', i / 3.0, 'deep', jsonb_build_array(null, true, '')), nextval('public.records_rev') from generate_series(1, ${N}) i;
  insert into public.records values ('${B}', 'plan:secretplan1', '{"title": "Zebra of B"}', nextval('public.records_rev'));
  create schema reminders; create table reminders.queue (user_id uuid, id text, at timestamptz, title text, body text, view text);
  insert into reminders.queue values ('${A}', 'plan:z', now() + interval '1 day', 'Zebra soon', 'Zebra at 3', 'calendar');
  create schema sharing; create table sharing.people (user_id uuid primary key, name text not null, face text not null); insert into sharing.people values ('${A}', 'Zebra Ana', 'happy');
  create table sharing.things (id uuid primary key, owner uuid not null, kind text not null, title text not null, body text not null default '', rev int not null default 1, edited uuid, at timestamptz not null default now()); insert into sharing.things values ('${T}', '${A}', 'list', 'Zebra list', '');
  create table sharing.entries (thing uuid not null, id text not null, text text not null, got boolean not null default false, at timestamptz not null default now(), primary key (thing, id)); insert into sharing.entries values ('${T}', 'e', 'Zebra food');`);
const { as, pg } = await database([A, B], older), mine = (uid, rest = '') => as('authenticated', uid, `select id, data, rev from public.records ${rest}`);

test('everything from before is still there, for its owner only', async () => {
  const rows = await mine(A, 'order by rev');
  assert.equal(rows.length, N); assert.deepEqual(rows[1], { id: 'plan:secretplan2', rev: 2, data: { type: 'plan', title: 'Zebra – “é” 2', n: rows[1].data.n, deep: [null, true, ''] } });
  assert.deepEqual((await mine(B)).map(r => r.data.title), ['Zebra of B']);
  const shared = (await as('authenticated', A, 'select public.share_view() v'))[0].v; assert.equal(shared.me.name, 'Zebra Ana'); assert.equal(shared.things[0].title, 'Zebra list'); assert.equal(shared.things[0].entries[0].text, 'Zebra food');
});
test('looking through every table as an administrator shows no words', async () => {
  await as('authenticated', A, 'select public.apply_ops($1)', [JSON.stringify([{ id: 'plan:secretplan1', patch: { title: 'Zebra changed' } }, { id: 'cycle:secretplan', patch: { note: 'Zebra' } }])]);
  assert.equal((await mine(A, `where id = 'plan:secretplan1'`))[0].data.type, 'plan'); assert.equal((await mine(A)).length, N + 1);
  const tables = (await pg.query(`select schemaname || '.' || tablename t from pg_tables where schemaname in ('public', 'sealed', 'reminders', 'sharing')`)).rows;
  assert.ok(tables.length >= 11);
  for (const { t } of tables) for (const how of ['x::text', `convert_from(convert_to(x::text, 'UTF8'), 'UTF8')`]) assert.equal((await pg.query(`select count(*)::int n from ${t} x where ${how} ~* 'zebra|secretplan'`)).rows[0].n, 0, t);
  for (const { t } of tables.filter(x => /records|waiting|things|people|entries/.test(x.t))) assert.equal((await pg.query(`select count(*)::int n from ${t} where encode(box, 'escape') ~* 'zebra|secretplan'`)).rows[0].n, 0, t);
  assert.equal((await pg.query('select * from public.records')).rows.length, 0);
});
test('unlocking someone’s entries needs a reason, leaves a trace, and is not for users', async () => {
  await assert.rejects(pg.query('select * from sealed.look($1, $2)', [B, 'x']), /why/); assert.equal((await pg.query('select * from sealed.looks')).rows.length, 0);
  assert.equal((await pg.query('select * from sealed.look($1, $2)', [B, 'They asked for help with a lost plan'])).rows[0].data.title, 'Zebra of B');
  assert.match((await pg.query('select * from sealed.looks')).rows[0].reason, /lost plan/);
  for (const role of ['anon', 'authenticated']) for (const f of [`sealed.look('${B}', 'a good long reason')`, 'sealed.key()', `sealed.open('x')`, `sealed.mark('${B}', 'x')`, `sealed.shut('{}')`]) await assert.rejects(as(role, A, `select * from ${f}`), /permission denied/, f);
  await assert.rejects(as('anon', '', 'select * from public.records'), /permission denied/);
});
test('reading stays quick, and a new key is never made while there is something to read', async () => {
  const t = Date.now(); assert.equal((await mine(A, 'where rev > 0 order by rev limit 500')).length, 500); const ms = Date.now() - t; console.log(`500 entries in ${ms} ms`); assert.ok(ms < 4000);
  const fs = await import('node:fs'), sql = fs.readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8').replace(/^create extension.*$/gm, '');
  await pg.exec(`update vault.secrets set name = 'moved'`); await assert.rejects(pg.exec(sql), /missing/); await assert.rejects(mine(A), /key is missing/);
  await pg.exec(`update vault.secrets set name = 'daybook'`); assert.equal((await mine(B)).length, 1);
});
