// A real Postgres (in memory) with the few Supabase pieces the setup files rely on.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

export async function database(users, before) {
  const pg = new PGlite({ extensions: { pgcrypto } });
  await pg.exec(`
    create schema extensions; create extension pgcrypto schema extensions;
    create schema vault; create table vault.secrets (name text unique, secret text); create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
    create function vault.create_secret(text, text, text) returns void language sql as 'insert into vault.secrets values ($2, $1)';
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal', coalesce(nullif(current_setting('request.aal', true), ''), 'aal1')) || coalesce(nullif(current_setting('request.more', true), ''), '{}')::jsonb $$;
    create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade, status text not null);
    create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, not_after timestamptz, user_agent text);
    create schema cron; create table cron.job_run_details (end_time timestamptz); create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
    create schema net; create table net.sent (body jsonb); create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as 'insert into net.sent values (body) returning 1::bigint';`);
  for (const id of users) await pg.query('insert into auth.users values ($1)', [id]);
  // Like Supabase, which lets everyone use whatever is added to public unless the setup files take that away again.
  await pg.exec('alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant all on functions to anon, authenticated; alter default privileges in schema public grant all on sequences to anon, authenticated;');
  const file = name => fs.readFileSync(new URL(`../supabase/${name}.sql`, import.meta.url), 'utf8').replace(/^create extension.*$/gm, '');
  await before?.(pg);
  for (const name of ['setup', 'reminders', 'sharing', 'account']) { await pg.exec(file(name)); await pg.exec(file(name)); } // must be safe to run twice
  const as = (role, uid, sql, params, aal = 'aal1', more = {}) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid || '']);
    await tx.query(`select set_config('request.aal', $1, true)`, [aal]);
    await tx.query(`select set_config('request.more', $1, true)`, [JSON.stringify(more)]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(sql, params)).rows;
  });
  return { as, pg };
}
