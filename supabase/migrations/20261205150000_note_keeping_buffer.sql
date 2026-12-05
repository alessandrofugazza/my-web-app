begin;

alter table public.windows_topic_entries alter column topic_id drop not null;
alter table public.windows_topic_entries
  add constraint windows_topic_entries_topic_required
  check (section = 'buffer' or topic_id is not null);
grant update (topic_id) on public.windows_topic_entries to authenticated;

create index windows_topic_entries_buffer_idx
  on public.windows_topic_entries (user_id, created_at desc, id desc)
  where section = 'buffer';

create function public.website_sort_buffer_note(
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

revoke all on function public.website_sort_buffer_note(uuid, uuid, text, text) from public, anon;
grant execute on function public.website_sort_buffer_note(uuid, uuid, text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
