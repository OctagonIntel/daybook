-- Notifications for Daybook. Run setup.sql first, then this, then deploy functions/remind. Safe to run again.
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
create table if not exists reminders.queue (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (length(id) < 300), at timestamptz not null,
  title text not null check (length(title) < 200), body text not null check (length(body) < 400), view text not null check (length(view) < 40),
  primary key (user_id, id)
);
-- One-time passes. The sender only works for a call carrying one, so nobody else can use it.
create table if not exists reminders.passes (pass text primary key, at timestamptz not null default now());
create index if not exists queue_by_time on reminders.queue (at);
alter table reminders.keys enable row level security;
alter table reminders.devices enable row level security;
alter table reminders.queue enable row level security;
alter table reminders.passes enable row level security;

-- The key pair is made in your browser the first time; later devices use the same one.
create or replace function public.reminder_key(fresh jsonb default null) returns text
language plpgsql security definer set search_path = '' as $$
declare found text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if fresh is not null then
    if length(fresh::text) > 2000 or coalesce(fresh ->> 'site', '') not like 'https://%' or fresh ->> 'public' is null or jsonb_typeof(fresh -> 'private') is distinct from 'object' then raise exception 'Invalid key'; end if;
    insert into reminders.keys values (auth.uid(), fresh ->> 'public', fresh -> 'private', fresh ->> 'site') on conflict do nothing;
  end if;
  select k.public into found from reminders.keys k where k.user_id = auth.uid();
  return found;
end $$;
create or replace function public.reminder_device(endpoint text, p256dh text, auth_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into reminders.devices as d values (reminder_device.endpoint, auth.uid(), reminder_device.p256dh, auth_key, now())
  on conflict on constraint devices_pkey do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, seen = now();
  delete from reminders.devices d where d.user_id = auth.uid() and d.endpoint not in (select x.endpoint from reminders.devices x where x.user_id = auth.uid() order by x.seen desc limit 10);
end $$;
create or replace function public.reminder_device_off(endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from reminders.devices d where d.endpoint = reminder_device_off.endpoint and d.user_id = auth.uid();
$$;
-- Replaces the whole list of coming notifications.
create or replace function public.reminder_list(items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 200 then raise exception 'Invalid list'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 1));
  delete from reminders.queue q where q.user_id = auth.uid() and q.at > now(); -- anything already due is about to be sent
  insert into reminders.queue
    select auth.uid(), i ->> 'id', (i ->> 'at')::timestamptz, i ->> 'title', i ->> 'body', i ->> 'view' from jsonb_array_elements(items) i
    where (i ->> 'at')::timestamptz between now() and now() + interval '60 days' on conflict do nothing;
end $$;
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
  with due as (delete from reminders.queue where at <= now() returning *)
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
  if extract(hour from now()) = 3 and extract(minute from now()) = 0 then delete from cron.job_run_details where end_time < now() - interval '2 days'; end if;
end $$;
revoke all on function reminders.send_due() from public, anon, authenticated;
select cron.schedule('daybook-reminders', '* * * * *', 'select reminders.send_due()');
