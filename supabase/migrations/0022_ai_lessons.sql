-- Experience notes every H871 AI reads before it answers. Written on the "Kinh nghiệm AI" page.
-- Additive only: one new table. Requires 0001 (has_hub_role). Safe to run again.
begin;
create table if not exists public.ai_lessons (
  id uuid primary key default gen_random_uuid(),
  scope text not null default 'all' check (scope in ('all','motion','flow','analysis')),
  note text not null check (char_length(note) between 1 and 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ai_lessons_scope_idx on public.ai_lessons(scope, created_at desc);

alter table public.ai_lessons enable row level security;
revoke all on public.ai_lessons from anon;
grant select, insert, delete on public.ai_lessons to authenticated;

drop policy if exists "members read ai lessons" on public.ai_lessons;
create policy "members read ai lessons" on public.ai_lessons
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
drop policy if exists "editors add ai lessons" on public.ai_lessons;
create policy "editors add ai lessons" on public.ai_lessons
  for insert to authenticated with check (public.has_hub_role(array['admin','editor']) and created_by = auth.uid());
drop policy if exists "owner or admin delete ai lessons" on public.ai_lessons;
create policy "owner or admin delete ai lessons" on public.ai_lessons
  for delete to authenticated using (public.has_hub_role(array['admin']) or (public.has_hub_role(array['editor']) and created_by = auth.uid()));
commit;
