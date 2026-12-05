begin;

create table public.note_topic_subtopics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id text not null check (length(btrim(topic_id)) > 0),
  title text not null check (length(btrim(title)) between 1 and 200),
  priority smallint check (priority between 1 and 5),
  comment text check (comment is null or length(comment) <= 2000),
  on_hold boolean not null default false,
  hold_comment text check (hold_comment is null or length(hold_comment) <= 2000),
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index note_topic_subtopics_user_topic_created_idx
  on public.note_topic_subtopics (user_id, topic_id, created_at, id);

alter table public.note_topic_subtopics enable row level security;
revoke all on public.note_topic_subtopics from public, anon, authenticated;
grant select, insert, delete on public.note_topic_subtopics to authenticated;
grant update (title, priority, comment, on_hold, hold_comment)
  on public.note_topic_subtopics to authenticated;
create policy "Users manage their topic subtopics"
  on public.note_topic_subtopics for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create trigger note_topic_subtopics_revision
  before update on public.note_topic_subtopics
  for each row execute function public.website_update_topic_revision();

notify pgrst, 'reload schema';
commit;
