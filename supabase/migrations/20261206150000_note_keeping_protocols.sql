create table public.note_protocols (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  comment text check (comment is null or length(comment) <= 2000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.note_protocol_rules (
  id uuid primary key default gen_random_uuid(),
  protocol_id uuid not null,
  user_id uuid not null default auth.uid(),
  rule text not null check (length(btrim(rule)) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (protocol_id, user_id) references public.note_protocols (id, user_id) on delete cascade
);

create index note_protocols_user_created_at_idx on public.note_protocols (user_id, created_at, id);
create index note_protocol_rules_user_protocol_created_at_idx
  on public.note_protocol_rules (user_id, protocol_id, created_at, id);

alter table public.note_protocols enable row level security;
revoke all on public.note_protocols from public, anon, authenticated;
grant select, insert, delete on public.note_protocols to authenticated;
grant update (title, comment) on public.note_protocols to authenticated;
create policy "Users manage their note protocols" on public.note_protocols
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.note_protocol_rules enable row level security;
revoke all on public.note_protocol_rules from public, anon, authenticated;
grant select, insert, delete on public.note_protocol_rules to authenticated;
grant update (rule) on public.note_protocol_rules to authenticated;
create policy "Users manage their note protocol rules" on public.note_protocol_rules
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
