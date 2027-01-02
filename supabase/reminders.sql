-- Notifications for Little Dumpling. Run setup.sql first, then this, then deploy functions/remind. Safe to run again.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Not reachable through the API: only the functions below can touch it.
create schema if not exists reminders;
revoke all on schema reminders from public, anon, authenticated;

create table if not exists reminders.keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  public text not null, private jsonb not null, site text not null
);
create table if not exists reminders.devices (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) < 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) < 200), auth text not null check (length(auth) < 100),
  seen timestamptz not null default now()
);
-- What is coming up. The words are scrambled like everything else people write; only the time is readable.
create table if not exists reminders.waiting (
  user_id uuid not null references auth.users (id) on delete cascade,
  mark bytea not null, at timestamptz not null, box bytea not null, primary key (user_id, mark)
);
do $$ begin
  if to_regclass('reminders.queue') is not null then
    insert into reminders.waiting (user_id, mark, at, box) select q.user_id, sealed.mark(q.user_id, q.id), q.at, sealed.shut(jsonb_build_object('id', q.id, 'title', q.title, 'body', q.body, 'view', q.view)) from reminders.queue q;
    drop table reminders.queue;
  end if;
end $$;
-- Nudges about shared things wait here too, but come from someone else's change, so your own list never replaces them.
alter table reminders.waiting add column if not exists nudge boolean not null default false;
-- Who wants those nudges, and whether they may name anything. "nudged" keeps them from coming too often.
create table if not exists reminders.wants (user_id uuid primary key references auth.users (id) on delete cascade, shared boolean not null, hide boolean not null);
create table if not exists reminders.nudged (user_id uuid not null references auth.users (id) on delete cascade, mark bytea not null, at timestamptz not null, primary key (user_id, mark));
-- One-time passes. The sender only works for a call carrying one, so nobody else can use it.
create table if not exists reminders.passes (pass text primary key, at timestamptz not null default now());
create index if not exists waiting_by_time on reminders.waiting (at);
alter table reminders.keys enable row level security;
alter table reminders.devices enable row level security;
alter table reminders.waiting enable row level security;
alter table reminders.passes enable row level security;
alter table reminders.wants enable row level security;
alter table reminders.nudged enable row level security;

-- The key pair is made in your browser the first time; later devices use the same one.
create or replace function public.reminder_key(fresh jsonb default null) returns text
language plpgsql security definer set search_path = '' as $$
declare found text;
begin
  if sealed.me() is null then raise exception 'Not signed in'; end if;
  if fresh is not null then
    if length(fresh::text) > 2000 or coalesce(fresh ->> 'site', '') not like 'https://%' or fresh ->> 'public' is null or jsonb_typeof(fresh -> 'private') is distinct from 'object' then raise exception 'Invalid key'; end if;
    insert into reminders.keys values (sealed.me(), fresh ->> 'public', fresh -> 'private', fresh ->> 'site') on conflict do nothing;
  end if;
  select k.public into found from reminders.keys k where k.user_id = sealed.me();
  return found;
end $$;
create or replace function public.reminder_device(endpoint text, p256dh text, auth_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if sealed.me() is null then raise exception 'Not signed in'; end if;
  insert into reminders.devices as d values (reminder_device.endpoint, sealed.me(), reminder_device.p256dh, auth_key, now())
  on conflict on constraint devices_pkey do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, seen = now();
  delete from reminders.devices d where d.user_id = sealed.me() and d.endpoint not in (select x.endpoint from reminders.devices x where x.user_id = sealed.me() order by x.seen desc limit 10);
end $$;
create or replace function public.reminder_device_off(endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from reminders.devices d where d.endpoint = reminder_device_off.endpoint and d.user_id = sealed.me();
$$;
-- Replaces the whole list of coming notifications.
create or replace function public.reminder_list(items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if sealed.me() is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 200 then raise exception 'Invalid list'; end if;
  perform pg_advisory_xact_lock(hashtextextended(sealed.me()::text, 1));
  if exists (select 1 from jsonb_array_elements(items) i where coalesce(length(i ->> 'id'), 999) >= 300 or coalesce(length(i ->> 'title'), 999) >= 200 or coalesce(length(i ->> 'body'), 999) >= 400 or coalesce(length(i ->> 'view'), 999) >= 40) then raise exception 'Invalid list'; end if;
  delete from reminders.waiting q where q.user_id = sealed.me() and q.at > now() and not q.nudge; -- anything already due is about to be sent
  insert into reminders.waiting (user_id, mark, at, box)
    select sealed.me(), sealed.mark(sealed.me(), i ->> 'id'), (i ->> 'at')::timestamptz, sealed.shut(jsonb_build_object('id', i ->> 'id', 'title', i ->> 'title', 'body', i ->> 'body', 'view', i ->> 'view')) from jsonb_array_elements(items) i
    where (i ->> 'at')::timestamptz between now() and now() + interval '60 days' on conflict do nothing;
end $$;
-- Your choice about nudges. Changing it drops the ones still waiting, so none goes out under the old choice.
create or replace function public.reminder_wants(shared boolean, hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sealed.me();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from reminders.wants w where w.user_id = me and w.shared = reminder_wants.shared and w.hide = reminder_wants.hide) then return; end if;
  insert into reminders.wants as w values (me, coalesce(reminder_wants.shared, false), coalesce(reminder_wants.hide, true)) on conflict (user_id) do update set shared = excluded.shared, hide = excluded.hide;
  delete from reminders.waiting q where q.user_id = me and q.nudge;
end $$;
-- You've just looked, so nothing waiting is news any more.
create or replace function public.reminder_seen() returns void
language sql security definer set search_path = '' as $$
  with gone as (delete from reminders.waiting q where q.user_id = sealed.me() and q.nudge returning q.user_id, q.mark)
  delete from reminders.nudged n using gone where n.user_id = gone.user_id and n.mark = gone.mark;
$$;
-- Used by sharing.sql, never from outside. It waits a moment so a burst of changes is one nudge, and the same thing stays quiet for half an hour after.
create or replace function reminders.nudge(who uuid, about text, title text, body text, wait interval) returns void
language plpgsql set search_path = '' as $$
declare w reminders.wants; m bytea := sealed.mark(who, about); due timestamptz;
begin
  select * into w from reminders.wants x where x.user_id = who;
  if not coalesce(w.shared, false) or not exists (select 1 from reminders.devices d where d.user_id = who) then return; end if;
  if w.hide then title := 'Little Dumpling'; body := 'Something shared has news'; end if;
  due := greatest(now() + wait, (select n.at + interval '30 minutes' from reminders.nudged n where n.user_id = who and n.mark = m));
  insert into reminders.waiting (user_id, mark, at, box, nudge) values (who, m, due, sealed.shut(jsonb_build_object('id', about, 'title', left(title, 120), 'body', left(body, 240), 'view', 'shared')), true) on conflict do nothing;
  if found then insert into reminders.nudged as n values (who, m, due) on conflict (user_id, mark) do update set at = excluded.at; end if;
end $$;
revoke all on function reminders.nudge(uuid, text, text, text, interval) from public, anon, authenticated;
revoke all on function public.reminder_wants(boolean, boolean), public.reminder_seen() from public, anon;
grant execute on function public.reminder_wants(boolean, boolean), public.reminder_seen() to authenticated;
revoke all on function public.reminder_key(jsonb), public.reminder_device(text, text, text), public.reminder_device_off(text), public.reminder_list(jsonb) from public, anon;
grant execute on function public.reminder_key(jsonb), public.reminder_device(text, text, text), public.reminder_device_off(text), public.reminder_list(jsonb) to authenticated;

-- The sender asks this before doing anything. A pass works once, for five minutes, and can't be guessed.
create or replace function public.reminder_pass(pass text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from reminders.passes p where p.pass = reminder_pass.pass and p.at > now() - interval '5 minutes';
  return found;
end $$;
revoke all on function public.reminder_pass(text) from public;
grant execute on function public.reminder_pass(text) to anon, authenticated;

-- Hands over what is due, and takes it off the list so nothing is sent twice.
create or replace function reminders.send_due() returns void
language plpgsql security definer set search_path = '' as $$
declare messages jsonb; ticket text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  with gone as (delete from reminders.waiting where at <= now() returning *),
  due as (select g.user_id, g.at, o.v ->> 'id' as id, o.v ->> 'title' as title, o.v ->> 'body' as body, o.v ->> 'view' as view from gone g cross join lateral (select sealed.open(g.box) as v) o)
  select jsonb_agg(m) into messages from (
    select jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'title', due.title, 'body', due.body, 'view', due.view, 'tag', due.id,
      'keys', jsonb_build_object('public', k.public, 'private', k.private, 'site', k.site)) m
    from due join reminders.devices d using (user_id) join reminders.keys k using (user_id)
    where due.at > now() - interval '1 hour' and d.seen > now() - interval '60 days' limit 100) x;
  if messages is not null then
    delete from reminders.passes where at < now() - interval '5 minutes';
    insert into reminders.passes (pass) values (ticket);
    perform net.http_post(url := 'https://ihltlqdlpqouadzsfjmt.supabase.co/functions/v1/remind', body := jsonb_build_object('pass', ticket, 'messages', messages), headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 20000);
  end if;
  if extract(hour from now()) = 3 and extract(minute from now()) = 0 then delete from cron.job_run_details where end_time < now() - interval '2 days'; delete from reminders.nudged where at < now() - interval '1 day'; end if;
end $$;
revoke all on function reminders.send_due() from public, anon, authenticated;
select cron.schedule('daybook-reminders', '* * * * *', 'select reminders.send_due()');
