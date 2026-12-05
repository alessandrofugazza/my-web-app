begin;

alter table public.windows_topic_entries
  add column resource_up_next boolean not null default false,
  add constraint windows_topic_entries_up_next_resource_check
    check (not resource_up_next or section = 'sources');

create unique index windows_topic_entries_one_up_next_idx
  on public.windows_topic_entries (user_id, topic_id) where resource_up_next;

create function public.website_clear_resource_up_next_on_move()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.section <> 'sources' or new.topic_id is distinct from old.topic_id then
    new.resource_up_next := false;
  end if;
  return new;
end;
$$;

create trigger windows_topic_entries_clear_up_next
  before update on public.windows_topic_entries
  for each row execute function public.website_clear_resource_up_next_on_move();

create function public.website_set_resource_up_next(
  p_entry_id uuid, p_revision uuid, p_up_next boolean
)
returns setof public.windows_topic_entries
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  resource public.windows_topic_entries%rowtype;
begin
  if owner_id is null or p_up_next is null then
    raise exception 'Sign in and choose a valid Up next setting';
  end if;
  select * into resource from public.windows_topic_entries
    where id = p_entry_id and user_id = owner_id and section = 'sources';
  if not found then
    raise exception 'Resource changed or was removed. Reload the page before trying again';
  end if;

  -- Serialize replacements within this account and topic.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(owner_id::text || ':' || resource.topic_id, 0));
  select * into resource from public.windows_topic_entries
    where id = p_entry_id and user_id = owner_id and section = 'sources'
      and topic_id = resource.topic_id and revision = p_revision for update;
  if not found then
    raise exception 'Resource changed or was removed. Reload the page before trying again';
  end if;

  if p_up_next then
    return query update public.windows_topic_entries
      set resource_up_next = false
      where user_id = owner_id and topic_id = resource.topic_id
        and resource_up_next and id <> resource.id
      returning *;
  end if;
  return query update public.windows_topic_entries
    set resource_up_next = p_up_next
    where id = resource.id and user_id = owner_id
    returning *;
end;
$$;

revoke all on function public.website_set_resource_up_next(uuid, uuid, boolean) from public, anon;
grant execute on function public.website_set_resource_up_next(uuid, uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
