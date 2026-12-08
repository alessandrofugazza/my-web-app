begin;

create table public.planner_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  daily_order text[] not null default '{}',
  action_order text[] not null default '{}',
  review_order text[] not null default '{}',
  revision uuid not null default gen_random_uuid()
);

create table public.planner_cycles (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date + 6),
  primary key (user_id, start_date)
);

insert into public.planner_cycles (user_id, start_date, end_date)
  select distinct user_id, week_start, week_start + 6 from public.weekly_completions;

alter table public.weekly_completions
  drop constraint weekly_completions_week_start_check,
  drop constraint weekly_completions_check;
alter table public.weekly_completions rename column week_start to cycle_start;
alter table public.weekly_completions
  add check (completed_on >= cycle_start),
  add foreign key (user_id, cycle_start) references public.planner_cycles (user_id, start_date) on delete cascade;
revoke insert, delete on public.weekly_completions from authenticated;
revoke insert (user_id, cycle_start, task_key, completed_on, entry_count) on public.weekly_completions from authenticated;

create table public.planner_skipped_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  skipped_on date not null,
  cycle_start date not null,
  primary key (user_id, skipped_on),
  foreign key (user_id, cycle_start) references public.planner_cycles (user_id, start_date) on delete cascade,
  check (skipped_on >= cycle_start)
);

alter table public.planner_settings enable row level security;
alter table public.planner_cycles enable row level security;
alter table public.planner_skipped_days enable row level security;
revoke all on public.planner_settings, public.planner_cycles, public.planner_skipped_days from public, anon, authenticated;
grant select on public.planner_settings, public.planner_cycles, public.planner_skipped_days to authenticated;
create policy "Users read their planner settings" on public.planner_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users read their planner cycles" on public.planner_cycles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users read their skipped days" on public.planner_skipped_days
  for select to authenticated using ((select auth.uid()) = user_id);

create function public.website_planner_state(p_today date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cycle public.planner_cycles%rowtype;
  settings public.planner_settings%rowtype;
  next_start date;
begin
  if uid is null or p_today is null then raise exception 'Sign in and provide a planner date'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  insert into public.planner_settings (user_id) values (uid) on conflict do nothing;
  select * into settings from public.planner_settings where user_id = uid;
  select * into cycle from public.planner_cycles
    where user_id = uid and start_date <= p_today order by start_date desc limit 1;
  if not found then
    if exists (select 1 from public.planner_cycles where user_id = uid) then
      raise exception 'The planner date is earlier than your saved cycles. Check your date and refresh';
    end if;
    next_start := p_today - (extract(isodow from p_today)::integer - 1);
  elsif cycle.end_date < p_today then
    next_start := cycle.end_date + 1 + ((p_today - cycle.end_date - 1) / 7) * 7;
  end if;
  if next_start is not null then
    insert into public.planner_cycles (user_id, start_date, end_date)
      values (uid, next_start, next_start + 6) returning * into cycle;
  end if;
  return pg_catalog.jsonb_build_object(
    'settings', pg_catalog.to_jsonb(settings),
    'cycle', pg_catalog.to_jsonb(cycle),
    'skipped_today', exists (
      select 1 from public.planner_skipped_days where user_id = uid and skipped_on = p_today
    )
  );
end;
$$;

create function public.website_save_planner_settings(
  p_revision uuid, p_daily_order text[], p_action_order text[], p_review_order text[]
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  saved public.planner_settings%rowtype;
begin
  if uid is null or p_revision is null or p_daily_order is null or p_action_order is null or p_review_order is null
    or pg_catalog.array_ndims(p_daily_order) > 1 or pg_catalog.array_ndims(p_action_order) > 1
    or pg_catalog.array_ndims(p_review_order) > 1 then
    raise exception 'Invalid planner settings';
  end if;
  if exists (
    with keys as (
      select 1 as section, key from pg_catalog.unnest(p_daily_order) as key
      union all select 2, key from pg_catalog.unnest(p_action_order) as key
      union all select 3, key from pg_catalog.unnest(p_review_order) as key
    )
    select 1 from keys group by section, key having key is null or length(key) not between 1 and 100 or count(*) > 1
  ) then raise exception 'Planner priorities must contain unique, nonempty keys'; end if;
  update public.planner_settings
    set daily_order = p_daily_order, action_order = p_action_order, review_order = p_review_order,
      revision = gen_random_uuid()
    where user_id = uid and revision = p_revision returning * into saved;
  if not found then raise exception 'Planner settings changed elsewhere. Reload settings before saving'; end if;
  return pg_catalog.to_jsonb(saved);
end;
$$;

create function public.website_shift_planner_day(p_cycle_start date, p_today date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cycle public.planner_cycles%rowtype;
begin
  if uid is null or p_today is null or p_cycle_start is null then raise exception 'Invalid planner date'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select * into cycle from public.planner_cycles where user_id = uid and start_date = p_cycle_start for update;
  if not found or p_today not between cycle.start_date and cycle.end_date
    or exists (select 1 from public.planner_cycles where user_id = uid and start_date > cycle.start_date) then
    raise exception 'The weekly cycle changed. Refresh the planner before shifting a day';
  end if;
  insert into public.planner_skipped_days (user_id, skipped_on, cycle_start)
    values (uid, p_today, cycle.start_date) on conflict do nothing;
  if found then
    update public.planner_cycles set end_date = end_date + 1
      where user_id = uid and start_date = cycle.start_date;
  end if;
  return public.website_planner_state(p_today);
end;
$$;

create function public.website_set_planner_completion(
  p_cycle_start date, p_today date, p_task_key text, p_entry_count integer, p_completed boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cycle public.planner_cycles%rowtype;
begin
  if uid is null or p_today is null or p_cycle_start is null or p_task_key is null
    or length(p_task_key) not between 1 and 100 or p_entry_count is null or p_entry_count < 0
    or p_completed is null then raise exception 'Invalid weekly completion'; end if;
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
    insert into public.weekly_completions (user_id, cycle_start, task_key, completed_on, entry_count)
      values (uid, cycle.start_date, p_task_key, p_today, p_entry_count) on conflict do nothing;
  else
    delete from public.weekly_completions where user_id = uid and cycle_start = cycle.start_date and task_key = p_task_key;
  end if;
end;
$$;

revoke all on function public.website_planner_state(date) from public, anon;
revoke all on function public.website_save_planner_settings(uuid, text[], text[], text[]) from public, anon;
revoke all on function public.website_shift_planner_day(date, date) from public, anon;
revoke all on function public.website_set_planner_completion(date, date, text, integer, boolean) from public, anon;
grant execute on function public.website_planner_state(date) to authenticated;
grant execute on function public.website_save_planner_settings(uuid, text[], text[], text[]) to authenticated;
grant execute on function public.website_shift_planner_day(date, date) to authenticated;
grant execute on function public.website_set_planner_completion(date, date, text, integer, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
