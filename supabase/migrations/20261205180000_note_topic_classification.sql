begin;

create table public.note_topic_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 200),
  unique (user_id, id)
);

create table public.note_topic_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 200),
  unique (user_id, id)
);

create unique index note_topic_categories_user_name_idx on public.note_topic_categories (user_id, lower(name));
create unique index note_topic_tags_user_name_idx on public.note_topic_tags (user_id, lower(name));

create table public.note_topic_classifications (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id text not null check (length(btrim(topic_id)) > 0),
  category_id uuid,
  revision uuid not null default gen_random_uuid(),
  primary key (user_id, topic_id),
  foreign key (user_id, category_id) references public.note_topic_categories (user_id, id)
);

create table public.note_topic_tag_assignments (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id text not null,
  tag_id uuid not null,
  primary key (user_id, topic_id, tag_id),
  foreign key (user_id, topic_id) references public.note_topic_classifications (user_id, topic_id) on delete cascade,
  foreign key (user_id, tag_id) references public.note_topic_tags (user_id, id)
);

create index note_topic_classifications_category_idx on public.note_topic_classifications (user_id, category_id);
create index note_topic_tag_assignments_tag_idx on public.note_topic_tag_assignments (user_id, tag_id);

alter table public.note_topic_categories enable row level security;
alter table public.note_topic_tags enable row level security;
alter table public.note_topic_classifications enable row level security;
alter table public.note_topic_tag_assignments enable row level security;

revoke all on public.note_topic_categories, public.note_topic_tags,
  public.note_topic_classifications, public.note_topic_tag_assignments from public, anon, authenticated;
grant select, delete on public.note_topic_categories, public.note_topic_tags to authenticated;
grant insert (user_id, name) on public.note_topic_categories, public.note_topic_tags to authenticated;
grant update (name) on public.note_topic_categories, public.note_topic_tags to authenticated;
grant select on public.note_topic_classifications, public.note_topic_tag_assignments to authenticated;

create policy "Users manage their note topic categories" on public.note_topic_categories
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their note topic tags" on public.note_topic_tags
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their note topic classifications" on public.note_topic_classifications
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their note topic tag assignments" on public.note_topic_tag_assignments
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger note_topic_classifications_revision
  before update on public.note_topic_classifications
  for each row execute function public.website_update_topic_revision();

create function public.website_get_topic_classification(p_topic_id text)
returns jsonb language sql security invoker set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'category_id', (select category_id from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id),
    'revision', (select revision from public.note_topic_classifications
      where user_id = (select auth.uid()) and topic_id = p_topic_id),
    'tag_ids', coalesce((select pg_catalog.jsonb_agg(tag_id order by tag_id)
      from public.note_topic_tag_assignments where user_id = (select auth.uid()) and topic_id = p_topic_id), '[]'::jsonb)
  );
$$;

create function public.website_save_topic_classification(
  p_topic_id text, p_category_id uuid, p_tag_ids uuid[], p_expected_revision uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  current_revision uuid;
  inserted_rows integer;
begin
  if current_user_id is null or p_topic_id is null or length(btrim(p_topic_id)) = 0
     or p_tag_ids is null or pg_catalog.array_position(p_tag_ids, null) is not null
     or (select count(*) from pg_catalog.unnest(p_tag_ids)) <>
        (select count(distinct tag_id) from pg_catalog.unnest(p_tag_ids) as tag_id) then
    raise exception 'Invalid topic classification';
  end if;
  if not exists (
    select 1 from public.mywindowsapp_topic_snapshots
      where user_id = current_user_id and (topics ? p_topic_id or (app_state -> 'buttons') ? p_topic_id)
    union all
    select 1 from public.mywindowsapp_topic_details where user_id = current_user_id and topics ? p_topic_id
    union all
    select 1 from public.website_note_topics where user_id = current_user_id and id = p_topic_id
  ) then
    raise exception 'Topic is no longer available. Refresh topics and try again';
  end if;

  insert into public.note_topic_classifications (user_id, topic_id)
    values (current_user_id, p_topic_id) on conflict (user_id, topic_id) do nothing;
  get diagnostics inserted_rows = row_count;
  select revision into current_revision from public.note_topic_classifications
    where user_id = current_user_id and topic_id = p_topic_id for update;
  if (p_expected_revision is null and inserted_rows = 0)
     or (p_expected_revision is not null and p_expected_revision is distinct from current_revision) then
    raise exception 'Topic classification changed elsewhere. Reload before saving';
  end if;

  update public.note_topic_classifications set category_id = p_category_id
    where user_id = current_user_id and topic_id = p_topic_id;
  delete from public.note_topic_tag_assignments where user_id = current_user_id and topic_id = p_topic_id;
  insert into public.note_topic_tag_assignments (user_id, topic_id, tag_id)
    select current_user_id, p_topic_id, tag_id from pg_catalog.unnest(p_tag_ids) as tag_id;
  return public.website_get_topic_classification(p_topic_id);
end;
$$;

revoke all on function public.website_get_topic_classification(text) from public, anon;
revoke all on function public.website_save_topic_classification(text, uuid, uuid[], uuid) from public, anon;
grant execute on function public.website_get_topic_classification(text) to authenticated;
grant execute on function public.website_save_topic_classification(text, uuid, uuid[], uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
