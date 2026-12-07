begin;

alter table public.life_ideas add constraint life_ideas_user_id_id_key unique (user_id, id);

create table public.life_idea_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 200),
  unique (user_id, id)
);
create unique index life_idea_tags_user_name_idx on public.life_idea_tags (user_id, lower(name));

create table public.life_idea_tag_assignments (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  idea_id uuid not null,
  tag_id uuid not null,
  primary key (user_id, idea_id, tag_id),
  foreign key (user_id, idea_id) references public.life_ideas (user_id, id) on delete cascade,
  foreign key (user_id, tag_id) references public.life_idea_tags (user_id, id)
);
create index life_idea_tag_assignments_tag_idx on public.life_idea_tag_assignments (user_id, tag_id);

alter table public.life_idea_tags enable row level security;
alter table public.life_idea_tag_assignments enable row level security;
revoke all on public.life_idea_tags, public.life_idea_tag_assignments from public, anon, authenticated;
grant select, delete on public.life_idea_tags to authenticated;
grant insert (user_id, name) on public.life_idea_tags to authenticated;
grant update (name) on public.life_idea_tags to authenticated;
grant select on public.life_idea_tag_assignments to authenticated;
create policy "Users manage their idea tags" on public.life_idea_tags
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their idea tag assignments" on public.life_idea_tag_assignments
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.website_save_life_idea(
  p_id uuid, p_revision uuid, p_title text, p_comment text, p_priority smallint, p_on_hold boolean, p_tag_ids uuid[]
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  saved public.life_ideas%rowtype;
begin
  if uid is null or p_tag_ids is null or pg_catalog.array_position(p_tag_ids, null) is not null
    or (select count(*) from pg_catalog.unnest(p_tag_ids)) <>
       (select count(distinct tag_id) from pg_catalog.unnest(p_tag_ids) as tag_id)
    or (p_id is null) <> (p_revision is null) then
    raise exception 'Invalid idea or tag selection';
  end if;
  if p_id is null then
    insert into public.life_ideas (user_id, title, comment, priority, on_hold)
      values (uid, p_title, p_comment, p_priority, p_on_hold) returning * into saved;
  else
    update public.life_ideas set title = p_title, comment = p_comment, priority = p_priority, on_hold = p_on_hold
      where user_id = uid and id = p_id and revision = p_revision returning * into saved;
    if not found then
      raise exception 'This idea changed or was removed elsewhere. Reload the page before trying again';
    end if;
    delete from public.life_idea_tag_assignments where user_id = uid and idea_id = saved.id;
  end if;
  insert into public.life_idea_tag_assignments (user_id, idea_id, tag_id)
    select uid, saved.id, tag_id from pg_catalog.unnest(p_tag_ids) as tag_id;
  return pg_catalog.to_jsonb(saved);
end;
$$;
revoke all on function public.website_save_life_idea(uuid, uuid, text, text, smallint, boolean, uuid[]) from public, anon;
grant execute on function public.website_save_life_idea(uuid, uuid, text, text, smallint, boolean, uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
