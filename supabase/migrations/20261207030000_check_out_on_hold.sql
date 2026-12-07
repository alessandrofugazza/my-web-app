begin;

alter table public.note_check_entries add column on_hold boolean not null default false;
grant insert (on_hold), update (on_hold) on public.note_check_entries to authenticated;

notify pgrst, 'reload schema';
commit;
