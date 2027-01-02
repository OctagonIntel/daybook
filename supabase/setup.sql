-- Little Dumpling database setup. Paste into Supabase > SQL Editor and run. Safe to run again, and it moves an older, readable table across.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault with schema vault;

-- What people write is stored scrambled, in a schema the API can't reach. Looking through the tables shows nothing readable.
-- The key is in Supabase Vault, so whoever runs the project can still unlock things, but only on purpose: see sealed.look below.
create schema if not exists sealed;
revoke all on schema sealed from public, anon, authenticated;
create table if not exists sealed.records (
  user_id uuid not null references auth.users (id) on delete cascade,
  mark bytea not null, -- a fingerprint of the record's id, because ids can say what something is about
  box bytea not null, rev bigint not null, primary key (user_id, mark)
);
create index if not exists sealed_by_rev on sealed.records (user_id, rev);
create table if not exists sealed.looks (at timestamptz not null default now(), by text not null default session_user, user_id uuid not null, reason text not null);
alter table sealed.records enable row level security;
alter table sealed.looks enable row level security;
create sequence if not exists public.records_rev;

-- Losing this key means losing everything scrambled with it, so a second one is never made while there is something to read.
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'daybook') then
    if exists (select 1 from sealed.records) then raise exception 'The daybook key is missing from Vault. Put it back before going on.'; end if;
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'daybook', 'Unlocks what people write in Little Dumpling. Never delete this.');
  end if;
end $$;
create or replace function sealed.key() returns text language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'daybook';
  if k is null then raise exception 'The daybook key is missing'; end if;
  return k;
end $$;
-- The key is already random, so it needs no slow stretching for every row.
create or replace function sealed.shut(what jsonb) returns bytea language sql volatile security definer set search_path = '' as $$
  select extensions.pgp_sym_encrypt(what::text, sealed.key(), 'cipher-algo=aes256, s2k-mode=1');
$$;
create or replace function sealed.open(box bytea) returns jsonb language sql stable security definer set search_path = '' as $$
  select extensions.pgp_sym_decrypt(box, sealed.key())::jsonb;
$$;
-- Who is asking. With two-step sign-in turned on, a password alone is nobody: the second step has to be done too. Everything below,
-- and everything in reminders.sql and sharing.sql, asks this instead of trusting the sign-in by itself.
create or replace function sealed.me() returns uuid language sql stable security definer set search_path = '' as $$
  select auth.uid() where coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
create or replace function sealed.mark(who uuid, id text) returns bytea language sql stable security definer set search_path = '' as $$
  select extensions.hmac(who::text || '/' || id, sealed.key(), 'sha256');
$$;

-- Moves an older table across in one go. Every row is read back and compared, and if anything differs nothing changes at all.
do $$ begin
  if exists (select 1 from pg_class where oid = to_regclass('public.records') and relkind = 'r') then
    lock table public.records in access exclusive mode;
    insert into sealed.records select r.user_id, sealed.mark(r.user_id, r.id), sealed.shut(jsonb_build_object('id', r.id, 'data', r.data)), r.rev from public.records r;
    if exists (select 1 from public.records r left join sealed.records s on s.user_id = r.user_id and s.mark = sealed.mark(r.user_id, r.id)
      where s.box is null or s.rev <> r.rev or sealed.open(s.box) is distinct from jsonb_build_object('id', r.id, 'data', r.data))
      or (select count(*) from public.records) <> (select count(*) from sealed.records) then raise exception 'The copy did not match, so nothing was changed'; end if;
    drop table public.records;
  end if;
end $$;

-- What the app reads: your own rows and nobody else's. Opened by an administrator it is simply empty.
create or replace view public.records with (security_barrier = true) as
  select r.user_id, o.v ->> 'id' as id, o.v -> 'data' as data, r.rev from sealed.records r cross join lateral (select sealed.open(r.box) as v) o where r.user_id = (select sealed.me());
revoke all on public.records from public, anon, authenticated;
revoke all on sequence public.records_rev from public, anon, authenticated;
grant select on public.records to authenticated;

-- Applies a list of {id, patch} changes in order, merging field by field, so two
-- devices editing different fields of the same thing both keep their change.
create or replace function public.apply_ops(ops jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sealed.me(); op jsonb; m bytea; had jsonb; new jsonb;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(ops) is distinct from 'array' or jsonb_array_length(ops) > 500 then raise exception 'Invalid changes'; end if;
  -- One writer at a time per user, so a device can't read past a change that is still being saved.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  for op in select value from jsonb_array_elements(ops) with ordinality order by ordinality loop
    if coalesce(length(op ->> 'id'), 0) not between 1 and 300 or jsonb_typeof(op -> 'patch') is distinct from 'object' then raise exception 'Invalid change'; end if;
    m := sealed.mark(me, op ->> 'id'); had := null;
    select sealed.open(r.box) -> 'data' into had from sealed.records r where r.user_id = me and r.mark = m;
    new := coalesce(had, '{}') || (op -> 'patch');
    if length(new::text) >= 100000 then raise exception 'That is too long to save'; end if;
    insert into sealed.records as r values (me, m, sealed.shut(jsonb_build_object('id', op ->> 'id', 'data', new)), nextval('public.records_rev'))
    on conflict (user_id, mark) do update set box = excluded.box, rev = excluded.rev;
  end loop;
end $$;
revoke all on function public.apply_ops(jsonb) from public, anon;
grant execute on function public.apply_ops(jsonb) to authenticated;

-- For whoever runs the project, and only when it can't be avoided: select * from sealed.look('<user id>', 'why'). Each use is written down in sealed.looks.
create or replace function sealed.look(person uuid, reason text) returns table (id text, data jsonb) language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(coalesce(reason, ''))) < 10 then raise exception 'Write down why this is needed'; end if;
  insert into sealed.looks (user_id, reason) values (person, trim(look.reason));
  return query select o.v ->> 'id', o.v -> 'data' from sealed.records r cross join lateral (select sealed.open(r.box) as v) o where r.user_id = person;
end $$;
revoke all on all functions in schema sealed from public, anon, authenticated;
-- The view above needs these two. They can't be called by name from outside, and are no use without the scrambled rows.
grant execute on function sealed.open(bytea), sealed.me() to authenticated;
