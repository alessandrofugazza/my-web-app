create table public.note_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text check (description is null or length(description) <= 2000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.note_project_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null default auth.uid(),
  section text not null check (section in ('ideas', 'features', 'improvements', 'checks', 'polish')),
  title text not null check (length(btrim(title)) between 1 and 500),
  comment text check (comment is null or length(comment) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.note_projects (id, user_id) on delete cascade
);

create index note_projects_user_created_at_idx on public.note_projects (user_id, created_at, id);
create index note_project_entries_user_project_section_created_at_idx
  on public.note_project_entries (user_id, project_id, section, created_at, id);

alter table public.note_projects enable row level security;
revoke all on public.note_projects from public, anon, authenticated;
grant select, insert, delete on public.note_projects to authenticated;
grant update (title, description) on public.note_projects to authenticated;
create policy "Users manage their note projects" on public.note_projects
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.note_project_entries enable row level security;
revoke all on public.note_project_entries from public, anon, authenticated;
grant select, insert, delete on public.note_project_entries to authenticated;
grant update (title, comment) on public.note_project_entries to authenticated;
create policy "Users manage their note project entries" on public.note_project_entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
