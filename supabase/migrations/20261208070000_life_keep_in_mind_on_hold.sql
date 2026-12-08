begin;

alter table public.life_keep_in_mind add column on_hold boolean not null default false;
grant insert (on_hold), update (on_hold) on public.life_keep_in_mind to authenticated;

notify pgrst, 'reload schema';
commit;
