begin;

alter table public.windows_topic_entries
  add column resource_comment text,
  add column resource_relevance smallint check (resource_relevance between 1 and 5),
  add column resource_link text check (resource_link ~* '^https?://[^[:space:]]+$'),
  add column last_edited_at timestamptz;

alter table public.windows_topic_entries alter column last_edited_at set default now();

grant update (resource_comment, resource_relevance, resource_link)
  on public.windows_topic_entries to authenticated;

create function public.website_set_topic_entry_edited_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.content is distinct from old.content
     or new.resource_comment is distinct from old.resource_comment
     or new.resource_relevance is distinct from old.resource_relevance
     or new.resource_link is distinct from old.resource_link then
    new.last_edited_at := pg_catalog.now();
  end if;
  return new;
end;
$$;

create trigger windows_topic_entries_edited_at
  before update on public.windows_topic_entries
  for each row execute function public.website_set_topic_entry_edited_at();

create or replace function public.website_sort_buffer_note(
  p_entry_id uuid, p_revision uuid, p_topic_id text, p_destination text
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  moved public.windows_topic_entries%rowtype;
  note_content text;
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
    note_content := moved.content
      || case when moved.resource_comment is null then '' else E'\nComment: ' || moved.resource_comment end
      || case when moved.resource_relevance is null then '' else E'\nRelevance: ' || moved.resource_relevance::text || '/5' end
      || case when moved.resource_link is null then '' else E'\nLink: ' || moved.resource_link end;
    insert into public.windows_topic_notepads as pad (user_id, topic_id, content)
      values (moved.user_id, p_topic_id, note_content)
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
