alter table public.todo_tasks
  add column is_important boolean not null default false;

notify pgrst, 'reload schema';
