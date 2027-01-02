-- Running your own account in Little Dumpling, without asking anyone. Run setup.sql, reminders.sql and sharing.sql first, then this. Safe to run again.

-- Not reachable through the API: only the functions below can touch it.
create schema if not exists account;
revoke all on schema account from public, anon, authenticated;
-- One spare code per person, for when the authenticator app is gone. Only a fingerprint of it is kept.
create table if not exists account.spare (user_id uuid primary key references auth.users (id) on delete cascade, code bytea not null);
create table if not exists account.tries (user_id uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now());
create index if not exists account_tries_by_user on account.tries (user_id, at);
alter table account.spare enable row level security;
alter table account.tries enable row level security;

-- Whether you proved who you are in the last ten minutes: with your password, your authenticator app ('totp'), or the link in a reset email.
-- A device left open isn't enough for anything that can't be undone.
create or replace function account.just(variadic how text[]) returns boolean language sql stable set search_path = '' as $$
  select coalesce(max((c ->> 'timestamp')::bigint) > extract(epoch from now()) - 600, false)
  from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]' end) c where c ->> 'method' = any (how);
$$;
create or replace function account.sure() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if sealed.me() is null then raise exception 'Not signed in'; end if;
  if not account.just('password') then raise exception 'Type your password again'; end if;
  return sealed.me();
end $$;

-- Deletes the whole account, straight away: login, entries, reminders, connections and everything it shared.
create or replace function public.account_delete() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := account.sure();
begin
  delete from auth.users u where u.id = me;
end $$;

-- Erases everything but the login. An empty marker stays for each entry, which is how your other devices find out.
create or replace function public.account_empty() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := account.sure();
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  update sealed.records r set box = sealed.shut(jsonb_build_object('id', sealed.open(r.box) ->> 'id', 'data', '{}'::jsonb)), rev = nextval('public.records_rev') where r.user_id = me;
  delete from sharing.things t where t.owner = me;
  delete from sharing.members m where m.user_id = me;
  delete from sharing.links l where me in (l.host, l.guest);
  delete from sharing.invites i where i.user_id = me;
  delete from sharing.people p where p.user_id = me;
  delete from reminders.waiting q where q.user_id = me;
  delete from reminders.nudged n where n.user_id = me;
  delete from reminders.wants w where w.user_id = me;
  delete from reminders.devices d where d.user_id = me;
end $$;

-- Where you're signed in, and whether you have a spare code.
create or replace function public.account_view() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := sealed.me();
begin
  if me is null then raise exception 'Not signed in'; end if;
  return jsonb_build_object('spare', exists (select 1 from account.spare s where s.user_id = me),
    'devices', coalesce((select jsonb_agg(x order by x ->> 'seen' desc) from (select jsonb_build_object('id', s.id, 'what', left(s.user_agent, 400), 'since', s.created_at, 'seen', greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'), 'here', s.id::text = auth.jwt() ->> 'session_id') x
      from auth.sessions s where s.user_id = me and (s.not_after is null or s.not_after > now()) order by s.updated_at desc nulls last limit 50) y), '[]'));
end $$;
create or replace function public.account_device_out(device uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if sealed.me() is null then raise exception 'Not signed in'; end if;
  delete from auth.sessions s where s.id = account_device_out.device and s.user_id = sealed.me();
end $$;

-- A fresh spare code, replacing any earlier one, right after a code from the authenticator app. 12 characters from 32. make = false forgets it.
create or replace function public.account_spare(make boolean default true) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := sealed.me(); code text := '';
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not account.just('totp') then raise exception 'Type a code from your authenticator app again'; end if;
  delete from account.spare s where s.user_id = me;
  if not make then return null; end if;
  for i in 1..12 loop code := code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(uuid_send(gen_random_uuid()), 0) & 31) + 1, 1); end loop;
  insert into account.spare values (me, sha256(convert_to(code, 'UTF8')));
  return code;
end $$;
-- Uses it, which turns two-step sign-in off. This is the one place that listens to a password or reset email alone (auth.uid(), not sealed.me()), because the
-- second step is what's missing. Answers in words instead of failing, so that wrong guesses are still counted: five an hour.
create or replace function public.account_use_spare(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); tidy text := regexp_replace(upper(coalesce(account_use_spare.code, '')), '[^A-Z0-9]', '', 'g');
begin
  if me is null or not account.just('password', 'recovery', 'otp') then raise exception 'Type your password again'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 3));
  delete from account.tries t where t.at < now() - interval '1 hour';
  if (select count(*) from account.tries t where t.user_id = me) >= 5 then return 'slow'; end if;
  insert into account.tries (user_id) values (me);
  delete from account.spare s where s.user_id = me and s.code = sha256(convert_to(tidy, 'UTF8'));
  if not found then return 'wrong'; end if;
  delete from auth.mfa_factors f where f.user_id = me;
  return 'ok';
end $$;

revoke all on function account.just(text[]), account.sure() from public, anon, authenticated;
revoke all on function public.account_delete(), public.account_empty(), public.account_view(), public.account_device_out(uuid), public.account_spare(boolean), public.account_use_spare(text) from public, anon;
grant execute on function public.account_delete(), public.account_empty(), public.account_view(), public.account_device_out(uuid), public.account_spare(boolean), public.account_use_spare(text) to authenticated;
