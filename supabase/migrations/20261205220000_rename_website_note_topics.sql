begin;

grant update (name) on public.website_note_topics to authenticated;

notify pgrst, 'reload schema';
commit;
