// A real Postgres (in memory) with the few Supabase pieces setup.sql relies on.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export async function database(users) {
  const pg = new PGlite();
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`);
  for (const id of users) await pg.query('insert into auth.users values ($1)', [id]);
  const setup = fs.readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
  await pg.exec(setup);
  await pg.exec(setup); // must be safe to run twice
  const as = (role, uid, sql, params) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(sql, params)).rows;
  });
  return { as };
}
