begin;

create function public.website_create_topic_with_status(
  p_name text, p_category_id uuid, p_tag_ids uuid[],
  p_relevance smallint, p_on_hold boolean, p_hold_comment text
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  created_topic jsonb;
begin
  if p_on_hold is null or p_tag_ids is null then
    raise exception 'Invalid topic or classification';
  end if;

  created_topic := public.website_create_classified_topic(p_name, null, '{}'::uuid[]);
  if p_category_id is not null or pg_catalog.cardinality(p_tag_ids) > 0
     or p_relevance is not null or p_on_hold or p_hold_comment is not null then
    perform public.website_save_topic_metadata(
      created_topic ->> 'id', p_category_id, p_tag_ids, null, p_relevance, p_on_hold, p_hold_comment
    );
  end if;
  return created_topic;
end;
$$;

revoke all on function public.website_create_topic_with_status(text, uuid, uuid[], smallint, boolean, text) from public, anon;
grant execute on function public.website_create_topic_with_status(text, uuid, uuid[], smallint, boolean, text) to authenticated;
notify pgrst, 'reload schema';
commit;
