begin;

alter table public.website_note_topics drop constraint website_note_topics_pkey;
alter table public.website_note_topics drop constraint website_note_topics_id_check;
alter table public.website_note_topics add primary key (user_id, id);
alter table public.website_note_topics add constraint website_note_topics_id_check
  check (length(btrim(id)) > 0);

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
    raise exception 'A Windows topic was removed on another device or deleted on the website. Update the Windows app and load cloud data before saving';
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

create function public.mywindowsapp_save_snapshot_with_removed(
  p_topics jsonb, p_app_state jsonb, p_details jsonb, p_expected jsonb, p_removed jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_snapshot jsonb;
  state jsonb;
  markers jsonb;
  item record;
begin
  if uid is null or pg_catalog.jsonb_typeof(p_expected) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_removed) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_topics) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_details) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_app_state) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_app_state -> 'buttons') is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_app_state -> 'order') is distinct from 'array' then
    raise exception 'Invalid snapshot or unauthenticated user';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  perform 1 from public.mywindowsapp_topic_snapshots where user_id = uid for update;
  perform 1 from public.mywindowsapp_topic_details where user_id = uid for update;
  select pg_catalog.jsonb_build_object(
    'topics', (select topics from public.mywindowsapp_topic_snapshots where user_id = uid),
    'app_state', (select app_state from public.mywindowsapp_topic_snapshots where user_id = uid),
    'details', (select topics from public.mywindowsapp_topic_details where user_id = uid)
  ) into current_snapshot;
  if current_snapshot is distinct from p_expected then
    raise exception using errcode = 'P0001', message = 'MYWINDOWSAPP_SYNC_CONFLICT';
  end if;
  state := current_snapshot -> 'app_state';
  if state is null or state = 'null'::jsonb then state := '{}'::jsonb; end if;
  if pg_catalog.jsonb_typeof(state) is distinct from 'object'
    or (state ? 'buttons' and pg_catalog.jsonb_typeof(state -> 'buttons') is distinct from 'object') then
    raise exception 'Windows cloud state is missing or invalid';
  end if;
  if state ? 'website_deleted_topics'
    and pg_catalog.jsonb_typeof(state -> 'website_deleted_topics') is distinct from 'object' then
    raise exception 'Invalid Windows deletion state';
  end if;
  markers := coalesce(state -> 'website_deleted_topics', '{}'::jsonb);
  for item in select key, value from pg_catalog.jsonb_each(p_removed) loop
    if item.key = '' or pg_catalog.jsonb_typeof(item.value) is distinct from 'string'
      or length(btrim(item.value #>> '{}')) not between 1 and 200
      or p_topics ? item.key or p_details ? item.key or (p_app_state -> 'buttons') ? item.key
      or (p_app_state -> 'order') ? item.key
      or p_app_state ->> 'notesTopic' = item.key or p_app_state ->> 'lastOpenedTopic' = item.key
      or not (coalesce((current_snapshot -> 'topics') ? item.key, false)
        or coalesce((current_snapshot -> 'details') ? item.key, false)
        or coalesce((state -> 'buttons') ? item.key, false)) then
      raise exception 'Invalid removed topic';
    end if;
    if p_app_state ->> 'activeTopic' = item.key then
      raise exception 'Finish the active topic before removing it';
    end if;
    if exists (select 1 from public.website_note_topics where user_id = uid and id = item.key) then
      raise exception 'A website topic already uses this topic ID';
    end if;
    insert into public.website_note_topics (user_id, id, name)
      values (uid, item.key, item.value #>> '{}');
    markers := markers || pg_catalog.jsonb_build_object(item.key, true);
  end loop;
  if p_removed <> '{}'::jsonb then
    insert into public.mywindowsapp_topic_snapshots (user_id, topics, app_state)
      values (uid, case when pg_catalog.jsonb_typeof(current_snapshot -> 'topics') = 'object'
        then current_snapshot -> 'topics' else '{}'::jsonb end,
        pg_catalog.jsonb_set(state, '{website_deleted_topics}', markers))
      on conflict (user_id) do update set app_state = excluded.app_state;
  end if;
  perform public.mywindowsapp_save_snapshot(p_topics, p_app_state, p_details);
end;
$$;

create function public.website_detach_windows_topic(p_topic_id text, p_fingerprint text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  summary jsonb;
  state jsonb;
  remaining jsonb;
  markers jsonb;
begin
  if uid is null or p_topic_id is null or p_fingerprint is null then
    raise exception 'Invalid topic request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  perform pg_catalog.set_config('lock_timeout', '5s', true);
  lock table public.mywindowsapp_topic_snapshots, public.mywindowsapp_topic_details,
    public.website_note_topics, public.windows_topic_entries, public.windows_topic_notepads,
    public.note_topic_subtopics, public.note_topic_classifications, public.note_topic_tag_assignments
    in share row exclusive mode;
  summary := public.website_windows_topic_deletion_summary(p_topic_id);
  if summary ->> 'fingerprint' is distinct from p_fingerprint then
    raise exception 'Topic data changed since the warning. Cancel and review it again';
  end if;
  select app_state into state from public.mywindowsapp_topic_snapshots where user_id = uid;
  if pg_catalog.jsonb_typeof(state) is distinct from 'object'
    or pg_catalog.jsonb_typeof(state -> 'buttons') is distinct from 'object'
    or pg_catalog.jsonb_typeof(state -> 'order') is distinct from 'array' then
    raise exception 'Windows cloud state is missing or invalid; sync the Windows app first';
  end if;
  if state ->> 'activeTopic' = p_topic_id then
    raise exception 'Finish this active topic in the Windows app and sync before removing its association';
  end if;
  if state ? 'website_deleted_topics'
    and pg_catalog.jsonb_typeof(state -> 'website_deleted_topics') is distinct from 'object' then
    raise exception 'Invalid Windows deletion state';
  end if;
  remaining := (state -> 'buttons') - p_topic_id;
  if remaining = '{}'::jsonb then raise exception 'At least one Windows topic must remain'; end if;
  if exists (select 1 from public.website_note_topics where user_id = uid and id = p_topic_id) then
    raise exception 'A website topic already uses this topic ID';
  end if;
  insert into public.website_note_topics (user_id, id, name) values (uid, p_topic_id, summary ->> 'name');
  markers := coalesce(state -> 'website_deleted_topics', '{}'::jsonb) || pg_catalog.jsonb_build_object(p_topic_id, true);
  state := pg_catalog.jsonb_set(state, '{buttons}', remaining);
  state := pg_catalog.jsonb_set(state, '{order}', coalesce(
    (select pg_catalog.jsonb_agg(value order by ordinal)
      from pg_catalog.jsonb_array_elements(state -> 'order') with ordinality as x(value, ordinal)
      where value <> pg_catalog.to_jsonb(p_topic_id)), '[]'::jsonb));
  state := pg_catalog.jsonb_set(state, '{website_deleted_topics}', markers);
  if state ->> 'notesTopic' = p_topic_id then state := pg_catalog.jsonb_set(state, '{notesTopic}', '""'::jsonb); end if;
  if state ->> 'lastOpenedTopic' = p_topic_id then state := pg_catalog.jsonb_set(state, '{lastOpenedTopic}', '""'::jsonb); end if;
  update public.mywindowsapp_topic_snapshots set topics = topics - p_topic_id, app_state = state where user_id = uid;
  update public.mywindowsapp_topic_details set topics = topics - p_topic_id where user_id = uid;
end;
$$;

revoke all on function public.mywindowsapp_save_snapshot_with_removed(jsonb, jsonb, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function public.mywindowsapp_save_snapshot_with_removed(jsonb, jsonb, jsonb, jsonb, jsonb)
  to authenticated;
revoke all on function public.website_detach_windows_topic(text, text) from public, anon;
grant execute on function public.website_detach_windows_topic(text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
