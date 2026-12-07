begin;

alter table public.note_check_entries alter column category_id drop not null;

notify pgrst, 'reload schema';
commit;
