begin;

alter table public.note_project_entries drop constraint note_project_entries_section_check;
alter table public.note_project_entries add constraint note_project_entries_section_check
  check (section in ('ideas', 'features', 'improvements', 'checks', 'polish', 'questions'));

notify pgrst, 'reload schema';
commit;
