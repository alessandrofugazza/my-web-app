begin;

create table public.weekly_completions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  task_key text not null check (length(task_key) between 1 and 100),
  completed_on date not null check (completed_on between week_start and week_start + 6),
  entry_count integer not null check (entry_count >= 0),
  primary key (user_id, week_start, task_key)
);

alter table public.weekly_completions enable row level security;
revoke all on public.weekly_completions from public, anon, authenticated;
grant select, delete on public.weekly_completions to authenticated;
grant insert (user_id, week_start, task_key, completed_on, entry_count) on public.weekly_completions to authenticated;

create policy "Users manage their weekly completions" on public.weekly_completions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
commit;
