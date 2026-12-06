begin;

alter table public.windows_topic_entries drop constraint windows_topic_entries_section_check;
alter table public.windows_topic_entries add constraint windows_topic_entries_section_check
  check (section in ('buffer', 'learn', 'sources', 'less_relevant_sources', 'resource_origins', 'check_out'));
alter table public.windows_topic_entries
  add column resource_quote text check (resource_quote is null or length(resource_quote) <= 10000),
  add column resource_source_id uuid references public.windows_topic_entries(id) on delete set null,
  add column resource_source_name text check (resource_source_name is null or length(resource_source_name) between 1 and 200),
  add constraint windows_topic_entries_origin_name_check
    check (section <> 'resource_origins' or (content = btrim(content) and length(content) between 1 and 200));

create unique index windows_topic_resource_origin_name_idx
  on public.windows_topic_entries (user_id, topic_id, lower(content)) where section = 'resource_origins';
create index windows_topic_resource_source_idx
  on public.windows_topic_entries (resource_source_id) where resource_source_id is not null;
grant update (resource_quote, resource_source_id, resource_source_name)
  on public.windows_topic_entries to authenticated;

create function public.website_set_resource_source_name()
returns trigger language plpgsql set search_path = '' as $$
declare
  origin_name text;
begin
  if new.resource_source_id is not null then
    if new.section not in ('sources', 'less_relevant_sources', 'buffer') then
      raise exception 'Only resources and buffered resources can have a source';
    end if;
    select content into origin_name from public.windows_topic_entries
      where id = new.resource_source_id and user_id = new.user_id and section = 'resource_origins'
        and (new.section = 'buffer' or topic_id = new.topic_id);
    if not found then
      raise exception 'Source is no longer available for this topic';
    end if;
    new.resource_source_name := origin_name;
  end if;
  return new;
end;
$$;

create trigger windows_topic_entries_source_name
  before insert or update on public.windows_topic_entries
  for each row execute function public.website_set_resource_source_name();

create function public.website_refresh_resource_source_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.section = 'resource_origins' and new.section = 'resource_origins'
      and new.content is distinct from old.content then
    update public.windows_topic_entries set resource_source_name = new.content
      where resource_source_id = new.id and user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger windows_topic_entries_refresh_source_name
  after update on public.windows_topic_entries
  for each row execute function public.website_refresh_resource_source_name();

create or replace function public.website_set_topic_entry_edited_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.content is distinct from old.content
     or new.resource_comment is distinct from old.resource_comment
     or new.resource_relevance is distinct from old.resource_relevance
     or new.resource_link is distinct from old.resource_link
     or new.resource_quote is distinct from old.resource_quote
     or new.resource_source_id is distinct from old.resource_source_id then
    new.last_edited_at := pg_catalog.now();
  end if;
  return new;
end;
$$;

create or replace function public.website_topic_workspace_counts()
returns table (topic_id text, subtopics bigint, learn bigint, resources bigint, notepad bigint, check_out bigint)
language sql stable security invoker set search_path = '' as $$
  select counts.topic_id, sum(counts.subtopics)::bigint, sum(counts.learn)::bigint,
    sum(counts.resources)::bigint, sum(counts.notepad)::bigint, sum(counts.check_out)::bigint
  from (
    select s.topic_id, count(*) as subtopics, 0::bigint as learn, 0::bigint as resources,
      0::bigint as notepad, 0::bigint as check_out
      from public.note_topic_subtopics s where s.user_id = (select auth.uid()) group by s.topic_id
    union all
    select e.topic_id, 0::bigint, count(*) filter (where e.section = 'learn'),
      count(*) filter (where e.section in ('sources', 'less_relevant_sources')), 0::bigint,
      count(*) filter (where e.section = 'check_out')
      from public.windows_topic_entries e
      where e.user_id = (select auth.uid()) and e.section in ('learn', 'sources', 'less_relevant_sources', 'check_out')
      group by e.topic_id
    union all
    select p.topic_id, 0::bigint, 0::bigint, 0::bigint, 1::bigint, 0::bigint
      from public.windows_topic_notepads p where p.user_id = (select auth.uid()) and length(p.content) > 0
  ) as counts
  group by counts.topic_id;
$$;

notify pgrst, 'reload schema';
commit;
