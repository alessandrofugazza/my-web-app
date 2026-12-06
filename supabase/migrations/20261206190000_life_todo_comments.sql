begin;

alter table public.life_todos
  add column comment text check (comment is null or (length(comment) <= 2000 and length(btrim(comment)) > 0));
grant insert (comment) on public.life_todos to authenticated;
grant update (comment) on public.life_todos to authenticated;

notify pgrst, 'reload schema';
commit;
