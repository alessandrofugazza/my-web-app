begin;

alter table public.windows_topic_entries drop constraint windows_topic_entries_section_check;
alter table public.windows_topic_entries add constraint windows_topic_entries_section_check
  check (section in ('buffer', 'learn', 'sources', 'check_out'));
alter table public.windows_topic_entries add constraint windows_topic_entries_check_out_fields_check
  check (section <> 'check_out' or (
    topic_id is not null and length(btrim(content)) between 1 and 200
    and (resource_comment is null or length(resource_comment) <= 2000)
    and (resource_link is null or length(resource_link) <= 2048)
    and resource_relevance is null
  ));

drop function public.website_topic_workspace_counts();
create function public.website_topic_workspace_counts()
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
      count(*) filter (where e.section = 'sources'), 0::bigint, count(*) filter (where e.section = 'check_out')
      from public.windows_topic_entries e
      where e.user_id = (select auth.uid()) and e.section in ('learn', 'sources', 'check_out') group by e.topic_id
    union all
    select p.topic_id, 0::bigint, 0::bigint, 0::bigint, 1::bigint, 0::bigint
      from public.windows_topic_notepads p where p.user_id = (select auth.uid()) and length(p.content) > 0
  ) as counts
  group by counts.topic_id;
$$;

revoke all on function public.website_topic_workspace_counts() from public, anon;
grant execute on function public.website_topic_workspace_counts() to authenticated;
notify pgrst, 'reload schema';
commit;
