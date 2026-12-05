create table public.windows_topic_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id text not null check (length(btrim(topic_id)) > 0),
  section text not null check (section in ('buffer', 'learn', 'sources')),
  content text not null check (length(btrim(content)) > 0),
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index windows_topic_entries_user_topic_created_idx
  on public.windows_topic_entries (user_id, topic_id, created_at, id);

alter table public.windows_topic_entries enable row level security;
revoke all on public.windows_topic_entries from public, anon, authenticated;
grant select, insert, delete on public.windows_topic_entries to authenticated;
grant update (section, content) on public.windows_topic_entries to authenticated;
create policy "Users manage their windows topic entries"
  on public.windows_topic_entries for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.windows_topic_notepads (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id text not null check (length(btrim(topic_id)) > 0),
  content text not null default '',
  revision uuid not null default gen_random_uuid(),
  primary key (user_id, topic_id)
);

create function public.website_update_topic_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := pg_catalog.gen_random_uuid();
  return new;
end;
$$;
create trigger windows_topic_notepads_revision
  before update on public.windows_topic_notepads
  for each row execute function public.website_update_topic_revision();
create trigger windows_topic_entries_revision
  before update on public.windows_topic_entries
  for each row execute function public.website_update_topic_revision();

alter table public.windows_topic_notepads enable row level security;
revoke all on public.windows_topic_notepads from public, anon, authenticated;
grant select, insert on public.windows_topic_notepads to authenticated;
grant update (content) on public.windows_topic_notepads to authenticated;
create policy "Users manage their windows topic notepads"
  on public.windows_topic_notepads for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.website_move_topic_entry_to_notepad(p_entry_id uuid, p_revision uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  moved public.windows_topic_entries%rowtype;
  result jsonb;
begin
  delete from public.windows_topic_entries
    where id = p_entry_id and user_id = (select auth.uid()) and section = 'buffer' and revision = p_revision
    returning * into moved;
  if not found then
    raise exception 'Buffer note changed, was removed, or was already moved';
  end if;
  insert into public.windows_topic_notepads as pad (user_id, topic_id, content)
    values (moved.user_id, moved.topic_id, moved.content)
    on conflict (user_id, topic_id) do update
      set content = case when pad.content = ''
        then excluded.content
        else pad.content || E'\n\n' || excluded.content end
    returning pg_catalog.jsonb_build_object('content', pad.content, 'revision', pad.revision) into result;
  return result;
end;
$$;

revoke all on function public.website_move_topic_entry_to_notepad(uuid, uuid) from public, anon;
grant execute on function public.website_move_topic_entry_to_notepad(uuid, uuid) to authenticated;

create function public.website_load_windows_topics()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'topics', (select topics from public.mywindowsapp_topic_snapshots where user_id = (select auth.uid())),
    'app_state', (select app_state from public.mywindowsapp_topic_snapshots where user_id = (select auth.uid())),
    'details', (select topics from public.mywindowsapp_topic_details where user_id = (select auth.uid()))
  );
$$;

revoke all on function public.website_load_windows_topics() from public, anon;
grant execute on function public.website_load_windows_topics() to authenticated;
notify pgrst, 'reload schema';
