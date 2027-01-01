-- Daybook database setup. Paste into Supabase > SQL Editor and run. Safe to run again.

create table if not exists public.records (
  user_id uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  id      text   not null check (length(id) between 1 and 300),
  data    jsonb  not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 100000),
  rev     bigint not null,
  primary key (user_id, id)
);
create index if not exists records_by_rev on public.records (user_id, rev);
create sequence if not exists public.records_rev;

-- Each signed-in user can only ever see and change their own rows.
alter table public.records enable row level security;
drop policy if exists "own rows" on public.records;
create policy "own rows" on public.records for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.records from anon, authenticated;
revoke all on sequence public.records_rev from anon, authenticated;
grant select, insert, update on public.records to authenticated;
grant usage on sequence public.records_rev to authenticated;

-- Applies a list of {id, patch} changes in order, merging field by field, so two
-- devices editing different fields of the same thing both keep their change.
create or replace function public.apply_ops(ops jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare op jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(ops) <> 'array' or jsonb_array_length(ops) > 500 then raise exception 'Invalid changes'; end if;
  -- One writer at a time per user, so a device can't read past a change that is still being saved.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  for op in select value from jsonb_array_elements(ops) with ordinality order by ordinality loop
    insert into public.records as r (user_id, id, data, rev)
    values (auth.uid(), op ->> 'id', op -> 'patch', nextval('public.records_rev'))
    on conflict (user_id, id) do update set data = r.data || excluded.data, rev = excluded.rev;
  end loop;
end $$;
revoke all on function public.apply_ops(jsonb) from public, anon;
grant execute on function public.apply_ops(jsonb) to authenticated;

-- Private photos. The app encrypts each one on your device first, so what is stored here can't be viewed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vault', 'vault', false, 6000000, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "own vault" on storage.objects;
create policy "own vault" on storage.objects for all to authenticated
  using (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
