alter table public.todo_tasks
  add column list_type text not null default 'regular'
  check (list_type in ('regular', 'daily'));

create index todo_tasks_user_list_created_at_idx
  on public.todo_tasks (user_id, list_type, created_at, id);
