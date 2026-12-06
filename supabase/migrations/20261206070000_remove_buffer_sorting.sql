begin;

drop function if exists public.website_sort_buffer_note(uuid, uuid, text, text);
drop function if exists public.website_move_topic_entry_to_notepad(uuid, uuid);

notify pgrst, 'reload schema';
commit;
