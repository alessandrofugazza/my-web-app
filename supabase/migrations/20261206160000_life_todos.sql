begin;

create table public.life_todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (title = btrim(title) and length(title) between 1 and 200),
  classification text check (classification in ('effort', 'menial', 'no hurry')),
  priority smallint check (priority between 1 and 5),
  is_priority boolean not null default false,
  on_hold boolean not null default false,
  completed boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index life_todos_user_created_idx on public.life_todos (user_id, created_at desc, id);

alter table public.life_todos enable row level security;
revoke all on public.life_todos from public, anon, authenticated;
grant select, delete on public.life_todos to authenticated;
grant insert (user_id, title, classification, priority, is_priority, on_hold, completed) on public.life_todos to authenticated;
grant update (title, classification, priority, is_priority, on_hold, completed) on public.life_todos to authenticated;

create policy "Users manage their life todos" on public.life_todos
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.life_todo_update_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision = gen_random_uuid();
  return new;
end;
$$;

create trigger life_todos_revision before update on public.life_todos
  for each row execute function public.life_todo_update_revision();

notify pgrst, 'reload schema';
commit;
