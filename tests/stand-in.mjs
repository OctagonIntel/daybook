// A real Postgres (in memory) with the few Supabase pieces the setup files rely on.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export async function database(users) {
  const pg = new PGlite();
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create schema cron; create table cron.job_run_details (end_time timestamptz); create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
    create schema net; create table net.sent (body jsonb); create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as 'insert into net.sent values (body) returning 1::bigint';`);
  for (const id of users) await pg.query('insert into auth.users values ($1)', [id]);
  const setup = fs.readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
  await pg.exec(setup);
  await pg.exec(setup); // must be safe to run twice
  const reminders = fs.readFileSync(new URL('../supabase/reminders.sql', import.meta.url), 'utf8').replace(/^create extension.*$/gm, '');
  await pg.exec(reminders);
  await pg.exec(reminders);
  const sharing = fs.readFileSync(new URL('../supabase/sharing.sql', import.meta.url), 'utf8');
  await pg.exec(sharing);
  await pg.exec(sharing);
  const as = (role, uid, sql, params) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(sql, params)).rows;
  });
  return { as, pg };
}
