alter table public.note_project_entries
  add column priority smallint check (priority between 1 and 5);

grant update (priority) on public.note_project_entries to authenticated;
