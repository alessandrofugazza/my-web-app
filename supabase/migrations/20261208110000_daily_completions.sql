begin;

create table public.daily_completions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  completed_on date not null,
  task_key text not null check (length(task_key) between 1 and 100),
  primary key (user_id, completed_on, task_key)
);

alter table public.daily_completions enable row level security;
revoke all on public.daily_completions from public, anon, authenticated;
grant select on public.daily_completions to authenticated;
create policy "Users read their daily completions" on public.daily_completions
  for select to authenticated using ((select auth.uid()) = user_id);

create function public.website_set_daily_completion(
  p_cycle_start date, p_today date, p_task_key text, p_completed boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cycle public.planner_cycles%rowtype;
begin
  if uid is null or p_today is null or p_cycle_start is null or p_task_key is null
    or length(p_task_key) not between 1 and 100 or p_completed is null then
    raise exception 'Invalid daily completion';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select * into cycle from public.planner_cycles where user_id = uid and start_date = p_cycle_start for update;
  if not found or p_today not between cycle.start_date and cycle.end_date
    or exists (select 1 from public.planner_cycles where user_id = uid and start_date > cycle.start_date) then
    raise exception 'The weekly cycle changed. Refresh the planner before updating completion';
  end if;
  if exists (select 1 from public.planner_skipped_days where user_id = uid and skipped_on = p_today) then
    raise exception 'Today has been skipped. Refresh the planner';
  end if;
  if p_completed then
    insert into public.daily_completions (user_id, completed_on, task_key)
      values (uid, p_today, p_task_key) on conflict do nothing;
  else
    delete from public.daily_completions where user_id = uid and completed_on = p_today and task_key = p_task_key;
  end if;
end;
$$;

revoke all on function public.website_set_daily_completion(date, date, text, boolean) from public, anon;
grant execute on function public.website_set_daily_completion(date, date, text, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
