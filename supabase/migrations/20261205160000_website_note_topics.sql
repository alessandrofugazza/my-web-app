begin;

create table public.website_note_topics (
  id text primary key default ('web:' || gen_random_uuid()::text),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  priority smallint check (priority between 1 and 99),
  created_at timestamptz not null default now(),
  check (id ~ '^web:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
);

create index website_note_topics_user_created_idx
  on public.website_note_topics (user_id, created_at, id);

alter table public.website_note_topics enable row level security;
revoke all on public.website_note_topics from public, anon, authenticated;
grant select on public.website_note_topics to authenticated;
grant insert (user_id, name, priority) on public.website_note_topics to authenticated;
create policy "Users manage their website note topics"
  on public.website_note_topics for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.website_sort_buffer_note(
  p_entry_id uuid, p_revision uuid, p_topic_id text, p_destination text
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  moved public.windows_topic_entries%rowtype;
begin
  if p_topic_id is null or length(btrim(p_topic_id)) = 0
     or p_destination is null or p_destination not in ('learn', 'sources', 'notepad') then
    raise exception 'Choose a topic and a valid destination';
  end if;
  if not exists (
    select 1 from public.mywindowsapp_topic_snapshots
      where user_id = (select auth.uid())
        and (topics ? p_topic_id or (app_state -> 'buttons') ? p_topic_id)
    union all
    select 1 from public.mywindowsapp_topic_details
      where user_id = (select auth.uid()) and topics ? p_topic_id
    union all
    select 1 from public.website_note_topics
      where user_id = (select auth.uid()) and id = p_topic_id
  ) then
    raise exception 'Destination topic is no longer available. Refresh topics and try again';
  end if;

  if p_destination = 'notepad' then
    delete from public.windows_topic_entries
      where id = p_entry_id and user_id = (select auth.uid())
        and section = 'buffer' and revision = p_revision returning * into moved;
    if not found then
      raise exception 'Buffer note changed or was already sorted';
    end if;
    insert into public.windows_topic_notepads as pad (user_id, topic_id, content)
      values (moved.user_id, p_topic_id, moved.content)
      on conflict (user_id, topic_id) do update
        set content = case when pad.content = '' then excluded.content
          else pad.content || E'\n\n' || excluded.content end;
  else
    update public.windows_topic_entries
      set topic_id = p_topic_id, section = p_destination
      where id = p_entry_id and user_id = (select auth.uid())
        and section = 'buffer' and revision = p_revision;
    if not found then
      raise exception 'Buffer note changed or was already sorted';
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
