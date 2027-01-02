-- Sharing for Little Dumpling. Run setup.sql first, then this. Safe to run again.
-- Nobody's own records are touched or opened up: shared things live here, apart, and only what someone chose to share is in it.

-- Not reachable through the API: only the functions below can touch it, and each one checks who is asking.
create schema if not exists sharing;
revoke all on schema sharing from public, anon, authenticated;

create table if not exists sharing.people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  box bytea not null, face text not null check (face in ('happy', 'love', 'party', 'nap'))
);
-- One code at a time per person. Only a fingerprint of it is kept.
create table if not exists sharing.invites (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code bytea not null unique, until timestamptz not null
);
create table if not exists sharing.tries (user_id uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now());
create index if not exists tries_by_user on sharing.tries (user_id, at);
-- host made the code, guest used it, and nothing can be shared until the host has said yes.
create table if not exists sharing.links (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references auth.users (id) on delete cascade, guest uuid not null references auth.users (id) on delete cascade,
  agreed boolean not null default false, check (host <> guest)
);
create unique index if not exists links_once on sharing.links (least(host, guest), greatest(host, guest));
create index if not exists links_by_guest on sharing.links (guest);
create table if not exists sharing.things (
  id uuid primary key, owner uuid not null references auth.users (id) on delete cascade,
  kind text not null, box bytea not null,
  rev int not null default 1, edited uuid references auth.users (id) on delete set null, at timestamptz not null default now()
);
create index if not exists things_by_owner on sharing.things (owner);
create table if not exists sharing.members (
  thing uuid not null references sharing.things (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade, primary key (thing, user_id)
);
create index if not exists members_by_user on sharing.members (user_id);
create table if not exists sharing.entries (
  thing uuid not null references sharing.things (id) on delete cascade, id text not null check (length(id) between 1 and 60),
  box bytea not null, got boolean not null default false, at timestamptz not null default clock_timestamp(), primary key (thing, id)
);
-- Pictures in shared notes. One never changes once it's here, so nobody has to fetch it twice, and it goes when the note stops showing it.
create table if not exists sharing.pics (
  thing uuid not null references sharing.things (id) on delete cascade, id text not null check (id ~ '^pic:[0-9a-f]{20}$'),
  box bytea not null, primary key (thing, id)
);
-- Names and words are scrambled like everything else people write ("box"). This moves any that were readable.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'sharing' and table_name = 'people' and column_name = 'name') then
    alter table sharing.people add box bytea; update sharing.people set box = sealed.shut(jsonb_build_object('name', name)); alter table sharing.people alter box set not null, drop name;
    alter table sharing.things add box bytea; update sharing.things set box = sealed.shut(jsonb_build_object('title', title, 'body', body)); alter table sharing.things alter box set not null, drop title, drop body;
    alter table sharing.entries add box bytea; update sharing.entries set box = sealed.shut(jsonb_build_object('text', text)); alter table sharing.entries alter box set not null, drop text;
  end if;
end $$;
-- Plans were added later, so an older table still has to let them in.
alter table sharing.things drop constraint if exists things_kind_check;
alter table sharing.things add constraint things_kind_check check (kind in ('note', 'list', 'plan'));
alter table sharing.people enable row level security;
alter table sharing.invites enable row level security;
alter table sharing.tries enable row level security;
alter table sharing.links enable row level security;
alter table sharing.things enable row level security;
alter table sharing.members enable row level security;
alter table sharing.entries enable row level security;
alter table sharing.pics enable row level security;

-- Who is asking. Everything below starts with this.
create or replace function sharing.me() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if sealed.me() is null then raise exception 'Not signed in'; end if;
  return sealed.me();
end $$;
-- The one rule for shared things: yours, or you were added to it.
create or replace function sharing.sees(who uuid, what uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from sharing.things t where t.id = what and t.owner = who) or exists (select 1 from sharing.members m where m.thing = what and m.user_id = who);
$$;

create or replace function sharing.named(who uuid) returns text language sql stable set search_path = '' as $$
  select sealed.open(p.box) ->> 'name' from sharing.people p where p.user_id = who;
$$;

-- Tells someone about a change, if reminders.sql is set up and they want to know. A nudge that fails must never stop the change itself.
create or replace function sharing.tell(who uuid, about text, title text, body text, wait interval) returns void language plpgsql set search_path = '' as $$
begin
  if to_regprocedure('reminders.nudge(uuid,text,text,text,interval)') is not null then perform reminders.nudge(who, 'shared:' || about, title, body, wait); end if;
exception when others then raise warning 'nudge: %', sqlerrm;
end $$;
-- Everyone who can see a thing, except whoever changed it.
create or replace function sharing.tell_all(thing uuid, me uuid, what text) returns void language plpgsql set search_path = '' as $$
declare t sharing.things; p uuid;
begin
  select * into t from sharing.things x where x.id = tell_all.thing;
  for p in select u from (select t.owner as u union select m.user_id from sharing.members m where m.thing = t.id) x where u <> me order by u loop
    perform sharing.tell(p, t.id::text, sealed.open(t.box) ->> 'title', sharing.named(me) || what, interval '2 minutes');
  end loop;
end $$;
-- Whoever can no longer see a thing isn't told about it either, even if a nudge was already waiting.
create or replace function sharing.hush() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('reminders.nudged') is not null then delete from reminders.waiting q where q.user_id = old.user_id and q.nudge and q.mark = sealed.mark(old.user_id, 'shared:' || old.thing); end if;
  return null;
end $$;
create or replace trigger hush after delete on sharing.members for each row execute function sharing.hush();

-- Everything you may see, or null when nothing changed since "seen". People are known by the link between you, never by account.
create or replace function public.share_view(seen text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := sharing.me(); v jsonb; tag text;
begin
  select jsonb_build_object(
    'me', (select jsonb_build_object('name', sharing.named(me), 'face', p.face) from sharing.people p where p.user_id = me),
    'invite', (select i.until from sharing.invites i where i.user_id = me and i.until > now()),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', sharing.named(p.user_id), 'face', p.face, 'state', case when l.agreed then 'on' when l.host = me then 'asks' else 'waiting' end) order by sharing.named(p.user_id), l.id)
      from sharing.links l join sharing.people p on p.user_id = case when l.host = me then l.guest else l.host end where me in (l.host, l.guest)), '[]'),
    'things', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'title', w.v ->> 'title', 'body', w.v ->> 'body', 'rev', t.rev, 'at', t.at, 'mine', t.owner = me,
        'owner', sharing.named(t.owner),
        'edited', case when t.edited <> me then sharing.named(t.edited) end,
        'with', coalesce((select jsonb_agg(sharing.named(m.user_id) order by sharing.named(m.user_id)) from sharing.members m where m.thing = t.id and m.user_id <> me), '[]'),
        'people', case when t.owner = me then coalesce((select jsonb_agg(l.id order by l.id) from sharing.members m join sharing.links l on me in (l.host, l.guest) and m.user_id in (l.host, l.guest) where m.thing = t.id), '[]') else '[]' end,
        'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'text', sealed.open(e.box) ->> 'text', 'got', e.got) order by e.at, e.id) from sharing.entries e where e.thing = t.id), '[]'),
        'pics', coalesce((select jsonb_agg(p.id order by p.id) from sharing.pics p where p.thing = t.id), '[]')) order by t.at desc, t.id)
      from sharing.things t cross join lateral (select sealed.open(t.box) as v) w where sharing.sees(me, t.id)), '[]')) into v;
  tag := md5(v::text);
  if tag = seen then return null; end if;
  return v || jsonb_build_object('tag', tag);
end $$;

create or replace function public.share_me(name text, face text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(length(trim(share_me.name)), 0) not between 1 and 40 then raise exception 'That name doesn’t fit'; end if;
  insert into sharing.people as p (user_id, box, face) values (sharing.me(), sealed.shut(jsonb_build_object('name', trim(share_me.name))), share_me.face) on conflict (user_id) do update set box = excluded.box, face = excluded.face;
end $$;

-- A fresh code, replacing any earlier one. 10 characters from 32, so about a million billion possibilities. make = false just cancels.
create or replace function public.share_invite(make boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); code text := ''; ends timestamptz := now() + interval '24 hours';
begin
  delete from sharing.invites i where i.user_id = me or i.until < now();
  if not make then return null; end if;
  if not exists (select 1 from sharing.people p where p.user_id = me) then raise exception 'Add your name first'; end if;
  for i in 1..10 loop code := code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(uuid_send(gen_random_uuid()), 0) & 31) + 1, 1); end loop;
  insert into sharing.invites values (me, sha256(convert_to(code, 'UTF8')), ends);
  return jsonb_build_object('code', code, 'until', ends);
end $$;

-- Uses a code. Answers in words instead of failing, so that wrong guesses are still counted.
create or replace function public.share_join(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); tidy text := regexp_replace(upper(coalesce(share_join.code, '')), '[^A-Z0-9]', '', 'g'); them uuid;
begin
  if not exists (select 1 from sharing.people p where p.user_id = me) then return 'name'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 2));
  delete from sharing.tries t where t.at < now() - interval '1 hour';
  if (select count(*) from sharing.tries t where t.user_id = me) >= 10 then return 'slow'; end if;
  insert into sharing.tries (user_id) values (me);
  select i.user_id into them from sharing.invites i where i.code = sha256(convert_to(tidy, 'UTF8')) and i.until > now() for update;
  if them is null then return 'wrong'; end if;
  if them = me then return 'own'; end if;
  if exists (select 1 from sharing.links l where me in (l.host, l.guest) and them in (l.host, l.guest)) then return 'already'; end if;
  if (select count(*) from sharing.links l where me in (l.host, l.guest)) >= 20 or (select count(*) from sharing.links l where them in (l.host, l.guest)) >= 20 then return 'full'; end if;
  delete from sharing.invites i where i.user_id = them;
  insert into sharing.links (host, guest) values (them, me) on conflict do nothing;
  perform sharing.tell(them, 'link', sharing.named(me) || ' used your code', 'Is it who you sent it to? Open Shared to say yes.', interval '0');
  return 'asked';
end $$;

-- yes: the host lets the guest in. no: either one ends it, and both lose what the other shared, at once.
create or replace function public.share_answer(person uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); l sharing.links;
begin
  if yes then
    update sharing.links k set agreed = true where k.id = person and k.host = me and not k.agreed returning * into l;
    if l.id is not null then perform sharing.tell(l.guest, 'link', sharing.named(me) || ' said yes', 'You can share lists, notes and plans now.', interval '0'); end if;
    return;
  end if;
  delete from sharing.links k where k.id = person and me in (k.host, k.guest) returning * into l;
  if l.id is null then return; end if;
  delete from sharing.members m using sharing.things t where t.id = m.thing and ((t.owner = l.host and m.user_id = l.guest) or (t.owner = l.guest and m.user_id = l.host));
end $$;

-- Makes or changes a note or list. "base" is the version you were looking at: if someone changed it meanwhile, nothing is overwritten and you get 0.
create or replace function public.share_save(thing uuid, kind text, title text, body text, base int) returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); now_at int; was text; words bytea;
begin
  if coalesce(length(trim(share_save.title)), 0) not between 1 and 120 or coalesce(length(share_save.body), 60001) > 60000 then raise exception 'That’s too long to save'; end if;
  words := sealed.shut(jsonb_build_object('title', trim(share_save.title), 'body', share_save.body));
  if base = 0 then
    if (select count(*) from sharing.things t where t.owner = me) >= 200 then raise exception 'That’s the most you can share. Delete something first.'; end if;
    insert into sharing.things as t (id, owner, kind, box, edited) values (share_save.thing, me, share_save.kind, words, me) on conflict do nothing returning t.rev into now_at;
    return coalesce(now_at, 0);
  end if;
  if not sharing.sees(me, share_save.thing) then raise exception 'Not found'; end if;
  update sharing.things t set box = words, rev = t.rev + 1, edited = me, at = now() where t.id = share_save.thing and t.rev = base returning t.rev, t.kind into now_at, was;
  if now_at is not null then delete from sharing.pics p where p.thing = share_save.thing and position(p.id in share_save.body) = 0; end if;
  if now_at is not null then perform sharing.tell_all(share_save.thing, me, case was when 'list' then ' renamed this list' when 'plan' then ' changed this plan' else ' changed this note' end); end if;
  return coalesce(now_at, 0);
end $$;

-- Adds a picture to a shared note. Only a picture or a drawing gets in, and only for people who can see the note.
create or replace function public.share_picture(thing uuid, id text, picture jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); host uuid; drawn boolean := coalesce((picture ->> 'strokes')::boolean, false); what text := picture ->> 'data';
begin
  select t.owner into host from sharing.things t where t.id = share_picture.thing and t.kind = 'note' and sharing.sees(me, t.id) for update;
  if host is null then raise exception 'Not found'; end if;
  if what is null or length(what) > 95000 or what !~ (case when drawn then '^\{' else '^data:image/(webp|jpeg|png);base64,' end) then raise exception 'That picture can’t be shared'; end if;
  if (select count(*) from sharing.pics p where p.thing = share_picture.thing) >= 60 then raise exception 'That’s the most pictures one shared note can hold'; end if;
  if (select count(*) from sharing.pics p join sharing.things t on t.id = p.thing where t.owner = host) >= 400 then raise exception 'That’s the most pictures that can be shared. Delete a shared note first.'; end if;
  insert into sharing.pics values (share_picture.thing, share_picture.id, sealed.shut(jsonb_build_object('strokes', drawn, 'data', what, 'w', (picture ->> 'w')::int, 'h', (picture ->> 'h')::int))) on conflict do nothing;
end $$;
-- Hands over pictures, a few at a time.
create or replace function public.share_pictures(thing uuid, ids jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := sharing.me();
begin
  if not sharing.sees(me, share_pictures.thing) then raise exception 'Not found'; end if;
  if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids) > 12 then raise exception 'Too many at once'; end if;
  return coalesce((select jsonb_agg(sealed.open(p.box) || jsonb_build_object('id', p.id)) from sharing.pics p where p.thing = share_pictures.thing and p.id in (select jsonb_array_elements_text(ids))), '[]');
end $$;

-- The owner picks who can see it, from people who are connected with them. The list replaces the one before.
create or replace function public.share_with(thing uuid, people jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); picked uuid[]; p uuid; called text;
begin
  select sealed.open(t.box) ->> 'title' into called from sharing.things t where t.id = share_with.thing and t.owner = me for update;
  if not found then raise exception 'Not found'; end if;
  -- Held until this is done, so someone who is being disconnected right now can't slip back in.
  select array_agg(x.other) into picked from (select case when l.host = me then l.guest else l.host end as other from sharing.links l
    where me in (l.host, l.guest) and l.agreed and l.id::text in (select jsonb_array_elements_text(people)) for share) x;
  delete from sharing.members m where m.thing = share_with.thing and m.user_id <> all (coalesce(picked, '{}'));
  for p in insert into sharing.members select share_with.thing, unnest(picked) on conflict do nothing returning user_id loop
    perform sharing.tell(p, share_with.thing::text, called, sharing.named(me) || ' shared this with you', interval '1 minute');
  end loop;
end $$;

-- The owner deletes it for everyone. Anyone else only takes themselves off it.
create or replace function public.share_leave(thing uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me();
begin
  delete from sharing.things t where t.id = share_leave.thing and t.owner = me;
  delete from sharing.members m where m.thing = share_leave.thing and m.user_id = me;
end $$;

-- Changes to lists: { thing, id, text, got } or { thing, id, gone: true }. Sending the same one twice does no harm. Changes to a list you
-- can no longer see are skipped, so one of them can't hold up the rest.
create or replace function public.share_entries(ops jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := sharing.me(); op jsonb; what uuid; added uuid[] := '{}';
begin
  if jsonb_typeof(ops) is distinct from 'array' or jsonb_array_length(ops) > 200 then raise exception 'Invalid changes'; end if;
  for op in select value from jsonb_array_elements(ops) with ordinality order by ordinality loop
    select t.id into what from sharing.things t where t.id = (op ->> 'thing')::uuid and t.kind = 'list' and sharing.sees(me, t.id) for update;
    continue when what is null;
    if (op ->> 'gone')::boolean then delete from sharing.entries e where e.thing = what and e.id = op ->> 'id'; continue; end if;
    if op ? 'text' then
      continue when (select count(*) from sharing.entries e where e.thing = what) >= 300;
      if coalesce(length(trim(op ->> 'text')), 0) not between 1 and 200 then raise exception 'Invalid changes'; end if;
      insert into sharing.entries (thing, id, box, got) values (what, op ->> 'id', sealed.shut(jsonb_build_object('text', trim(op ->> 'text'))), coalesce((op ->> 'got')::boolean, false)) on conflict do nothing;
      if found and what <> all (added) then added := added || what; end if;
    else update sharing.entries e set got = (op ->> 'got')::boolean where e.thing = what and e.id = op ->> 'id'; end if;
  end loop;
  foreach what in array added loop
    update sharing.things t set edited = me, at = now() where t.id = what;
    perform sharing.tell_all(what, me, ' added to this list');
  end loop;
end $$;

revoke all on function sharing.me(), sharing.sees(uuid, uuid), sharing.named(uuid), sharing.tell(uuid, text, text, text, interval), sharing.tell_all(uuid, uuid, text), sharing.hush() from public, anon, authenticated;
revoke all on function public.share_view(text), public.share_me(text, text), public.share_invite(boolean), public.share_join(text), public.share_answer(uuid, boolean), public.share_save(uuid, text, text, text, int), public.share_with(uuid, jsonb), public.share_leave(uuid), public.share_entries(jsonb), public.share_picture(uuid, text, jsonb), public.share_pictures(uuid, jsonb) from public, anon;
grant execute on function public.share_view(text), public.share_me(text, text), public.share_invite(boolean), public.share_join(text), public.share_answer(uuid, boolean), public.share_save(uuid, text, text, text, int), public.share_with(uuid, jsonb), public.share_leave(uuid), public.share_entries(jsonb), public.share_picture(uuid, text, jsonb), public.share_pictures(uuid, jsonb) to authenticated;
