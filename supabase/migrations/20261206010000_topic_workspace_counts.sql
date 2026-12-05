begin;

create function public.website_topic_workspace_counts()
returns table (topic_id text, subtopics bigint, learn bigint, resources bigint, notepad bigint)
language sql stable security invoker set search_path = '' as $$
  select counts.topic_id, sum(counts.subtopics)::bigint, sum(counts.learn)::bigint,
    sum(counts.resources)::bigint, sum(counts.notepad)::bigint
  from (
    select s.topic_id, count(*) as subtopics, 0::bigint as learn, 0::bigint as resources, 0::bigint as notepad
      from public.note_topic_subtopics s where s.user_id = (select auth.uid()) group by s.topic_id
    union all
    select e.topic_id, 0::bigint, count(*) filter (where e.section = 'learn'),
      count(*) filter (where e.section = 'sources'), 0::bigint
      from public.windows_topic_entries e
      where e.user_id = (select auth.uid()) and e.section in ('learn', 'sources') group by e.topic_id
    union all
    select p.topic_id, 0::bigint, 0::bigint, 0::bigint, 1::bigint
      from public.windows_topic_notepads p where p.user_id = (select auth.uid()) and length(p.content) > 0
  ) as counts
  group by counts.topic_id;
$$;

revoke all on function public.website_topic_workspace_counts() from public, anon;
grant execute on function public.website_topic_workspace_counts() to authenticated;
notify pgrst, 'reload schema';
commit;
