begin;

create function public.website_topic_deletion_summary(p_topic_id text)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  topic_name text;
  entry_state jsonb;
  subtopic_state jsonb;
  pad_state jsonb;
  classification_state jsonb;
  tag_state jsonb;
  sections jsonb;
  buffer_count bigint;
  result jsonb;
begin
  if uid is null then raise exception 'Sign in to manage topics'; end if;
  select name into topic_name from public.website_note_topics where user_id = uid and id = p_topic_id;
  if not found then raise exception 'Website topic no longer exists. Refresh topics and try again'; end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(id, revision, section) order by id), '[]'::jsonb),
    count(*) filter (where section = 'buffer')
    into entry_state, buffer_count
    from public.windows_topic_entries where user_id = uid and topic_id = p_topic_id;
  select coalesce(pg_catalog.jsonb_object_agg(section, amount), '{}'::jsonb) into sections
    from (select section, count(*) as amount from public.windows_topic_entries
      where user_id = uid and topic_id = p_topic_id and section <> 'buffer' group by section) as counts;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(id, revision) order by id), '[]'::jsonb)
    into subtopic_state from public.note_topic_subtopics where user_id = uid and topic_id = p_topic_id;
  select pg_catalog.jsonb_build_object('revision', revision, 'has_content', length(content) > 0)
    into pad_state from public.windows_topic_notepads where user_id = uid and topic_id = p_topic_id;
  select pg_catalog.jsonb_build_object('revision', revision, 'category', category_id is not null,
      'relevance', relevance is not null, 'on_hold', on_hold, 'hold_comment', hold_comment is not null)
    into classification_state from public.note_topic_classifications where user_id = uid and topic_id = p_topic_id;
  select coalesce(pg_catalog.jsonb_agg(tag_id order by tag_id), '[]'::jsonb)
    into tag_state from public.note_topic_tag_assignments where user_id = uid and topic_id = p_topic_id;

  result := pg_catalog.jsonb_build_object(
    'name', topic_name, 'sections', sections, 'subtopics', pg_catalog.jsonb_array_length(subtopic_state),
    'notepad', coalesce((pad_state ->> 'has_content')::boolean, false),
    'category', coalesce((classification_state ->> 'category')::boolean, false),
    'tags', pg_catalog.jsonb_array_length(tag_state),
    'status', coalesce((classification_state ->> 'relevance')::boolean, false)
      or coalesce((classification_state ->> 'on_hold')::boolean, false)
      or coalesce((classification_state ->> 'hold_comment')::boolean, false),
    'buffer', buffer_count
  );
  return result || pg_catalog.jsonb_build_object('fingerprint', pg_catalog.md5(
    pg_catalog.jsonb_build_array(topic_name, entry_state, subtopic_state, pad_state, classification_state, tag_state)::text));
end;
$$;

create function public.website_delete_note_topic(p_topic_id text, p_fingerprint text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_summary jsonb;
begin
  if uid is null or p_topic_id is null or p_fingerprint is null then
    raise exception 'Invalid topic deletion request';
  end if;
  current_summary := public.website_topic_deletion_summary(p_topic_id);
  if current_summary ->> 'fingerprint' is distinct from p_fingerprint then
    raise exception 'Topic data changed since the warning. Cancel and review it again before deleting';
  end if;

  -- Keep the confirmed summary valid until all related data has been removed.
  perform pg_catalog.set_config('lock_timeout', '5s', true);
  lock table public.website_note_topics, public.windows_topic_entries, public.windows_topic_notepads,
    public.note_topic_subtopics, public.note_topic_classifications, public.note_topic_tag_assignments
    in share row exclusive mode;
  current_summary := public.website_topic_deletion_summary(p_topic_id);
  if current_summary ->> 'fingerprint' is distinct from p_fingerprint then
    raise exception 'Topic data changed since the warning. Cancel and review it again before deleting';
  end if;

  update public.windows_topic_entries set topic_id = null
    where user_id = uid and topic_id = p_topic_id and section = 'buffer';
  delete from public.windows_topic_entries where user_id = uid and topic_id = p_topic_id;
  delete from public.windows_topic_notepads where user_id = uid and topic_id = p_topic_id;
  delete from public.note_topic_subtopics where user_id = uid and topic_id = p_topic_id;
  delete from public.note_topic_classifications where user_id = uid and topic_id = p_topic_id;
  delete from public.website_note_topics where user_id = uid and id = p_topic_id;
end;
$$;

revoke all on function public.website_topic_deletion_summary(text) from public, anon;
revoke all on function public.website_delete_note_topic(text, text) from public, anon;
grant execute on function public.website_topic_deletion_summary(text) to authenticated;
grant execute on function public.website_delete_note_topic(text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
