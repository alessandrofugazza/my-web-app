begin;

alter table public.note_topic_classifications
  add column relevance smallint check (relevance between 1 and 5),
  add column on_hold boolean not null default false,
  add column hold_comment text check (hold_comment is null or length(hold_comment) <= 2000);

create or replace function public.website_get_topic_classification(p_topic_id text)
returns jsonb language sql security invoker set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'category_id', (select category_id from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id),
    'revision', (select revision from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id),
    'tag_ids', coalesce((select pg_catalog.jsonb_agg(tag_id order by tag_id)
      from public.note_topic_tag_assignments where user_id = (select auth.uid()) and topic_id = p_topic_id), '[]'::jsonb),
    'relevance', (select relevance from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id),
    'on_hold', coalesce((select on_hold from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id), false),
    'hold_comment', (select hold_comment from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id)
  );
$$;

create function public.website_save_topic_metadata(
  p_topic_id text, p_category_id uuid, p_tag_ids uuid[], p_expected_revision uuid,
  p_relevance smallint, p_on_hold boolean, p_hold_comment text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_on_hold is null or (p_relevance is not null and p_relevance not between 1 and 5)
     or (p_hold_comment is not null and length(p_hold_comment) > 2000) then
    raise exception 'Invalid topic relevance or hold status';
  end if;

  perform public.website_save_topic_classification(p_topic_id, p_category_id, p_tag_ids, p_expected_revision);
  update public.note_topic_classifications
    set relevance = p_relevance, on_hold = p_on_hold, hold_comment = p_hold_comment
    where user_id = auth.uid() and topic_id = p_topic_id;
  return public.website_get_topic_classification(p_topic_id);
end;
$$;

revoke all on function public.website_save_topic_metadata(text, uuid, uuid[], uuid, smallint, boolean, text) from public, anon;
grant execute on function public.website_save_topic_metadata(text, uuid, uuid[], uuid, smallint, boolean, text) to authenticated;
notify pgrst, 'reload schema';
commit;
