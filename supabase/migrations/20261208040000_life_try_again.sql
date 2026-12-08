begin;

create table public.life_try_again (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (title = btrim(title) and length(title) between 1 and 200),
  comment text check (comment is null or length(comment) <= 2000),
  on_hold boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index life_try_again_user_created_idx on public.life_try_again (user_id, created_at desc, id);

alter table public.life_try_again enable row level security;
revoke all on public.life_try_again from public, anon, authenticated;
grant select, delete on public.life_try_again to authenticated;
grant insert (user_id, title, comment, on_hold) on public.life_try_again to authenticated;
grant update (title, comment, on_hold) on public.life_try_again to authenticated;

create policy "Users manage their try again entries" on public.life_try_again
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger life_try_again_revision before update on public.life_try_again
  for each row execute function public.life_todo_update_revision();

notify pgrst, 'reload schema';
commit;
