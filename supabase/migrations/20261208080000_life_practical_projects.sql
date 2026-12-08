begin;

create table public.life_practical_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (title = btrim(title) and length(title) between 1 and 200),
  comment text check (comment is null or length(comment) <= 2000),
  priority smallint check (priority between 1 and 5),
  on_hold boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index life_practical_projects_user_created_idx on public.life_practical_projects (user_id, created_at desc, id);

alter table public.life_practical_projects enable row level security;
revoke all on public.life_practical_projects from public, anon, authenticated;
grant select, delete on public.life_practical_projects to authenticated;
grant insert (user_id, title, comment, priority, on_hold) on public.life_practical_projects to authenticated;
grant update (title, comment, priority, on_hold) on public.life_practical_projects to authenticated;

create policy "Users manage their practical projects" on public.life_practical_projects
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger life_practical_projects_revision before update on public.life_practical_projects
  for each row execute function public.life_todo_update_revision();

notify pgrst, 'reload schema';
commit;
