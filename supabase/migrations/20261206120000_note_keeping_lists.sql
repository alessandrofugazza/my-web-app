create table public.note_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text check (description is null or length(description) <= 2000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.note_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null,
  user_id uuid not null default auth.uid(),
  title text not null check (length(btrim(title)) between 1 and 500),
  is_marked boolean not null default false,
  comment text check (comment is null or length(comment) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (list_id, user_id) references public.note_lists (id, user_id) on delete cascade
);

create index note_lists_user_created_at_idx on public.note_lists (user_id, created_at, id);
create index note_list_items_user_list_created_at_idx on public.note_list_items (user_id, list_id, created_at, id);

alter table public.note_lists enable row level security;
revoke all on public.note_lists from public, anon, authenticated;
grant select, insert, delete on public.note_lists to authenticated;
grant update (title, description) on public.note_lists to authenticated;
create policy "Users manage their note lists" on public.note_lists
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.note_list_items enable row level security;
revoke all on public.note_list_items from public, anon, authenticated;
grant select, insert, delete on public.note_list_items to authenticated;
grant update (title, is_marked, comment) on public.note_list_items to authenticated;
create policy "Users manage their note list items" on public.note_list_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
