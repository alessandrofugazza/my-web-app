begin;

create table public.note_check_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 200),
  unique (user_id, id)
);

create unique index note_check_categories_user_name_idx
  on public.note_check_categories (user_id, lower(name));

create table public.note_check_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (title = btrim(title) and length(title) between 1 and 200),
  category_id uuid not null,
  priority smallint check (priority between 1 and 5),
  comment text check (comment is null or (length(comment) <= 2000 and length(btrim(comment)) > 0)),
  link text check (link is null or (length(link) <= 2048 and link ~* '^https?://[^[:space:]]+$')),
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  foreign key (user_id, category_id) references public.note_check_categories (user_id, id)
);

create index note_check_entries_user_created_idx on public.note_check_entries (user_id, created_at desc, id);
create index note_check_entries_category_idx on public.note_check_entries (user_id, category_id);

alter table public.note_check_categories enable row level security;
alter table public.note_check_entries enable row level security;
revoke all on public.note_check_categories, public.note_check_entries from public, anon, authenticated;
grant select, delete on public.note_check_categories, public.note_check_entries to authenticated;
grant insert (user_id, name) on public.note_check_categories to authenticated;
grant update (name) on public.note_check_categories to authenticated;
grant insert (user_id, title, category_id, priority, comment, link) on public.note_check_entries to authenticated;
grant update (title, category_id, priority, comment, link) on public.note_check_entries to authenticated;

create policy "Users manage their check-out categories" on public.note_check_categories
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their check-out entries" on public.note_check_entries
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger note_check_entries_revision before update on public.note_check_entries
  for each row execute function public.website_update_topic_revision();

notify pgrst, 'reload schema';
commit;
