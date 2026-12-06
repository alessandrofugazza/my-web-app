alter table public.todo_tasks add column manual_order bigint;

with ranked as (
  select id, row_number() over (partition by user_id, list_type order by created_at, id) as position
  from public.todo_tasks
)
update public.todo_tasks as task set manual_order = ranked.position
from ranked where task.id = ranked.id;

create function public.reorder_todo_tasks(p_list_type text, p_task_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  task_count bigint;
  matched_count bigint;
begin
  if (select auth.uid()) is null or p_list_type is null
    or p_list_type not in ('regular', 'daily') or p_task_ids is null then
    raise exception 'Invalid todo list or task order';
  end if;

  perform 1 from public.todo_tasks
    where user_id = (select auth.uid()) and list_type = p_list_type
    order by id for update;

  select count(*), count(*) filter (where id = any(p_task_ids))
    into task_count, matched_count
    from public.todo_tasks
    where user_id = (select auth.uid()) and list_type = p_list_type;

  if task_count <> cardinality(p_task_ids) or matched_count <> task_count
    or (select count(distinct id) from unnest(p_task_ids) as ids(id)) <> task_count then
    raise exception 'Task list changed; reload before reordering';
  end if;

  update public.todo_tasks as task set manual_order = ordered.position
    from unnest(p_task_ids) with ordinality as ordered(id, position)
    where task.id = ordered.id and task.user_id = (select auth.uid())
      and task.list_type = p_list_type;
end;
$$;

revoke all on function public.reorder_todo_tasks(text, uuid[]) from public, anon;
grant execute on function public.reorder_todo_tasks(text, uuid[]) to authenticated;
