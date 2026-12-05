begin;

create function public.website_windows_topic_deletion_summary(p_topic_id text)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  snapshot jsonb;
  state jsonb;
  details jsonb;
  entry_state jsonb;
  subtopic_state jsonb;
  pad_state jsonb;
  classification_state jsonb;
  tag_state jsonb;
  sections jsonb;
  buffer_count bigint;
begin
  if uid is null or p_topic_id is null or p_topic_id = '' then
    raise exception 'Invalid topic or unauthenticated user';
  end if;
  select topics, app_state into snapshot, state from public.mywindowsapp_topic_snapshots where user_id = uid;
  select topics into details from public.mywindowsapp_topic_details where user_id = uid;
  if not (coalesce(snapshot ? p_topic_id, false) or coalesce(details ? p_topic_id, false)
      or coalesce((state -> 'buttons') ? p_topic_id, false)) then
    raise exception 'Windows topic no longer exists. Refresh topics and try again';
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(id, revision, section) order by id), '[]'::jsonb),
    count(*) filter (where section = 'buffer') into entry_state, buffer_count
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
  return pg_catalog.jsonb_build_object(
    'name', coalesce(nullif(details -> p_topic_id ->> 'name', ''), p_topic_id),
    'sections', sections, 'subtopics', pg_catalog.jsonb_array_length(subtopic_state),
    'notepad', coalesce((pad_state ->> 'has_content')::boolean, false),
    'category', coalesce((classification_state ->> 'category')::boolean, false),
    'tags', pg_catalog.jsonb_array_length(tag_state),
    'status', coalesce((classification_state ->> 'relevance')::boolean, false)
      or coalesce((classification_state ->> 'on_hold')::boolean, false)
      or coalesce((classification_state ->> 'hold_comment')::boolean, false),
    'buffer', buffer_count,
    'fingerprint', pg_catalog.md5(pg_catalog.jsonb_build_array(snapshot, state, details,
      entry_state, subtopic_state, pad_state, classification_state, tag_state)::text)
  );
end;
$$;

create function public.website_delete_windows_topic(p_topic_id text, p_fingerprint text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  state jsonb;
  remaining jsonb;
  deleted jsonb;
begin
  if uid is null or p_topic_id is null or p_fingerprint is null then raise exception 'Invalid deletion request'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  perform pg_catalog.set_config('lock_timeout', '5s', true);
  lock table public.mywindowsapp_topic_snapshots, public.mywindowsapp_topic_details,
    public.windows_topic_entries, public.windows_topic_notepads, public.note_topic_subtopics,
    public.note_topic_classifications, public.note_topic_tag_assignments in share row exclusive mode;
  if public.website_windows_topic_deletion_summary(p_topic_id) ->> 'fingerprint' is distinct from p_fingerprint then
    raise exception 'Topic data changed since the warning. Cancel and review it again before deleting';
  end if;
  select app_state into state from public.mywindowsapp_topic_snapshots where user_id = uid;
  if pg_catalog.jsonb_typeof(state) is distinct from 'object'
    or pg_catalog.jsonb_typeof(state -> 'buttons') is distinct from 'object'
    or pg_catalog.jsonb_typeof(state -> 'order') is distinct from 'array' then
    raise exception 'Windows cloud state is missing or invalid; sync the Windows app first';
  end if;
  if state ->> 'activeTopic' = p_topic_id then
    raise exception 'Finish this active topic in the Windows app and sync before deleting';
  end if;
  if state ? 'website_deleted_topics'
      and pg_catalog.jsonb_typeof(state -> 'website_deleted_topics') is distinct from 'object' then
    raise exception 'Invalid Windows deletion state';
  end if;
  remaining := (state -> 'buttons') - p_topic_id;
  if remaining = '{}'::jsonb then raise exception 'At least one Windows topic must remain'; end if;
  deleted := coalesce(state -> 'website_deleted_topics', '{}'::jsonb) || pg_catalog.jsonb_build_object(p_topic_id, true);
  state := pg_catalog.jsonb_set(state, '{buttons}', remaining);
  state := pg_catalog.jsonb_set(state, '{order}', coalesce(
    (select pg_catalog.jsonb_agg(value order by ordinal)
      from pg_catalog.jsonb_array_elements(state -> 'order') with ordinality as x(value, ordinal)
      where value <> pg_catalog.to_jsonb(p_topic_id)), '[]'::jsonb));
  state := pg_catalog.jsonb_set(state, '{website_deleted_topics}', deleted);
  if state ->> 'notesTopic' = p_topic_id then state := pg_catalog.jsonb_set(state, '{notesTopic}', '""'::jsonb); end if;
  if state ->> 'lastOpenedTopic' = p_topic_id then state := pg_catalog.jsonb_set(state, '{lastOpenedTopic}', '""'::jsonb); end if;
  update public.mywindowsapp_topic_snapshots set topics = topics - p_topic_id, app_state = state where user_id = uid;
  update public.mywindowsapp_topic_details set topics = topics - p_topic_id where user_id = uid;
  update public.windows_topic_entries set topic_id = null where user_id = uid and topic_id = p_topic_id and section = 'buffer';
  delete from public.windows_topic_entries where user_id = uid and topic_id = p_topic_id;
  delete from public.windows_topic_notepads where user_id = uid and topic_id = p_topic_id;
  delete from public.note_topic_subtopics where user_id = uid and topic_id = p_topic_id;
  delete from public.note_topic_classifications where user_id = uid and topic_id = p_topic_id;
end;
$$;

create or replace function public.mywindowsapp_save_snapshot(p_topics jsonb, p_app_state jsonb, p_details jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  deleted jsonb;
  has_deletions boolean;
begin
  if uid is null or pg_catalog.jsonb_typeof(p_topics) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_app_state) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_details) is distinct from 'object' then
    raise exception 'Invalid snapshot or unauthenticated user';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select app_state -> 'website_deleted_topics' into deleted from public.mywindowsapp_topic_snapshots where user_id = uid;
  if deleted is not null and pg_catalog.jsonb_typeof(deleted) is distinct from 'object' then
    raise exception 'Invalid Windows deletion state';
  end if;
  has_deletions := deleted is not null;
  deleted := coalesce(deleted, '{}'::jsonb);
  if exists (select 1 from pg_catalog.jsonb_object_keys(deleted) as d(id)
    where p_topics ? d.id or p_details ? d.id or (p_app_state -> 'buttons') ? d.id) then
    raise exception 'A topic was deleted on the website. Update the Windows app and load cloud data before saving';
  end if;
  if has_deletions then
    p_app_state := pg_catalog.jsonb_set(p_app_state, '{website_deleted_topics}', deleted);
  else
    p_app_state := p_app_state - 'website_deleted_topics';
  end if;
  insert into public.mywindowsapp_topic_snapshots (user_id, topics, app_state)
    values (uid, p_topics, p_app_state)
    on conflict (user_id) do update set topics = excluded.topics, app_state = excluded.app_state;
  insert into public.mywindowsapp_topic_details (user_id, topics) values (uid, p_details)
    on conflict (user_id) do update set topics = excluded.topics;
end;
$$;

revoke all on function public.website_windows_topic_deletion_summary(text) from public, anon;
revoke all on function public.website_delete_windows_topic(text, text) from public, anon;
grant execute on function public.website_windows_topic_deletion_summary(text) to authenticated;
grant execute on function public.website_delete_windows_topic(text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
