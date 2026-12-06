begin;

alter table public.life_todos rename column classification to section;
alter table public.life_todos drop constraint life_todos_classification_check;
update public.life_todos set section = 'unsorted' where section is null;
alter table public.life_todos
  alter column section set default 'unsorted',
  alter column section set not null,
  add constraint life_todos_section_check check (section in ('effort', 'menial', 'no hurry', 'unsorted'));

notify pgrst, 'reload schema';
commit;
