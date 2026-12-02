create unique index todo_tasks_id_user_id_idx on public.todo_tasks (id, user_id);

create table public.todo_subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null default auth.uid(),
  title text not null check (length(btrim(title)) > 0),
  is_done boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.todo_tasks (id, user_id) on delete cascade
);

alter table public.todo_subtasks enable row level security;

revoke all on public.todo_subtasks from public, anon, authenticated;
grant select, insert, delete on public.todo_subtasks to authenticated;
grant update (title, is_done) on public.todo_subtasks to authenticated;

create policy "Users manage their todo subtasks" on public.todo_subtasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index todo_subtasks_user_task_created_at_idx
  on public.todo_subtasks (user_id, task_id, created_at, id);
create index todo_subtasks_unfinished_task_idx
  on public.todo_subtasks (task_id) where not is_done;

create function public.check_todo_subtasks_before_completion()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' and old.status <> 'done' and exists (
    select 1 from public.todo_subtasks
    where task_id = new.id and user_id = new.user_id and not is_done
  ) then
    raise exception 'Complete all subtasks before marking the task done';
  end if;
  return new;
end;
$$;

create trigger check_todo_subtasks_before_completion
  before update of status on public.todo_tasks
  for each row execute function public.check_todo_subtasks_before_completion();

create function public.reopen_todo_task_for_subtask()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from public.todo_tasks
    where id = new.task_id and user_id = new.user_id for update;
  if not new.is_done then
    update public.todo_tasks set status = 'todo'
      where id = new.task_id and user_id = new.user_id and status = 'done';
  end if;
  return new;
end;
$$;

create trigger reopen_todo_task_for_subtask
  before insert or update of is_done on public.todo_subtasks
  for each row execute function public.reopen_todo_task_for_subtask();
