begin;

create function public.website_create_classified_topic(
  p_name text, p_category_id uuid, p_tag_ids uuid[]
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  created_topic public.website_note_topics%rowtype;
begin
  if auth.uid() is null or p_name is null or length(btrim(p_name)) not between 1 and 200
     or p_tag_ids is null then
    raise exception 'Invalid topic or classification';
  end if;

  insert into public.website_note_topics (user_id, name)
    values (auth.uid(), btrim(p_name)) returning * into created_topic;

  if p_category_id is not null or pg_catalog.cardinality(p_tag_ids) > 0 then
    perform public.website_save_topic_classification(created_topic.id, p_category_id, p_tag_ids, null);
  end if;

  return pg_catalog.jsonb_build_object('id', created_topic.id, 'name', created_topic.name);
end;
$$;

revoke all on function public.website_create_classified_topic(text, uuid, uuid[]) from public, anon;
grant execute on function public.website_create_classified_topic(text, uuid, uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
