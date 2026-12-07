begin;

create table public.life_keep_in_mind (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (title = btrim(title) and length(title) between 1 and 200),
  comment text check (comment is null or length(comment) <= 2000),
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index life_keep_in_mind_user_created_idx on public.life_keep_in_mind (user_id, created_at desc, id);

alter table public.life_keep_in_mind enable row level security;
revoke all on public.life_keep_in_mind from public, anon, authenticated;
grant select, delete on public.life_keep_in_mind to authenticated;
grant insert (user_id, title, comment) on public.life_keep_in_mind to authenticated;
grant update (title, comment) on public.life_keep_in_mind to authenticated;

create policy "Users manage their keep in mind entries" on public.life_keep_in_mind
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger life_keep_in_mind_revision before update on public.life_keep_in_mind
  for each row execute function public.life_todo_update_revision();

notify pgrst, 'reload schema';
commit;
