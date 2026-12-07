begin;

alter table public.life_todos drop constraint life_todos_section_check;
alter table public.life_todos add constraint life_todos_section_check
  check (section in ('effort', 'menial', 'no hurry', 'priorities', 'unsorted'));

notify pgrst, 'reload schema';
commit;
