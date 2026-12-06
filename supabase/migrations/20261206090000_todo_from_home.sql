alter table public.todo_tasks
  add column from_home boolean not null default false;

notify pgrst, 'reload schema';
