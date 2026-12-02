create table public.todo_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  complexity smallint check (complexity between 1 and 5),
  priority smallint check (priority between 1 and 5),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  created_at timestamptz not null default now()
);

alter table public.todo_tasks enable row level security;

grant select, insert, update on public.todo_tasks to authenticated;

create policy "Users manage their todo tasks" on public.todo_tasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index todo_tasks_user_created_at_idx on public.todo_tasks (user_id, created_at);
