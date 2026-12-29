-- Motion Simulator: saved setups and the experience notes the AI reads before suggesting.
-- Additive only: two new tables, no change to existing tables or policies.
-- Requires 0001 (has_hub_role). Safe to run again.
begin;
create table if not exists public.motion_configs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  model_name text not null default '' check (char_length(model_name) <= 200),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 1000000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.motion_lessons (
  id uuid primary key default gen_random_uuid(),
  model_name text not null default '' check (char_length(model_name) <= 200),
  part_name text not null default '' check (char_length(part_name) <= 200),
  mechanism text not null default '' check (char_length(mechanism) <= 200),
  operation text not null default '' check (char_length(operation) <= 200),
  link jsonb not null default '{}'::jsonb check (pg_column_size(link) < 2000),
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists motion_lessons_created_idx on public.motion_lessons(created_at desc);

alter table public.motion_configs enable row level security;
alter table public.motion_lessons enable row level security;
revoke all on public.motion_configs, public.motion_lessons from anon;
grant select, insert, delete on public.motion_configs, public.motion_lessons to authenticated;

drop policy if exists "members read motion configs" on public.motion_configs;
create policy "members read motion configs" on public.motion_configs
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
drop policy if exists "editors add motion configs" on public.motion_configs;
create policy "editors add motion configs" on public.motion_configs
  for insert to authenticated with check (public.has_hub_role(array['admin','editor']) and created_by = auth.uid());
drop policy if exists "owner or admin delete motion configs" on public.motion_configs;
create policy "owner or admin delete motion configs" on public.motion_configs
  for delete to authenticated using (public.has_hub_role(array['admin']) or (public.has_hub_role(array['editor']) and created_by = auth.uid()));

drop policy if exists "members read motion lessons" on public.motion_lessons;
create policy "members read motion lessons" on public.motion_lessons
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
drop policy if exists "editors add motion lessons" on public.motion_lessons;
create policy "editors add motion lessons" on public.motion_lessons
  for insert to authenticated with check (public.has_hub_role(array['admin','editor']) and created_by = auth.uid());
drop policy if exists "owner or admin delete motion lessons" on public.motion_lessons;
create policy "owner or admin delete motion lessons" on public.motion_lessons
  for delete to authenticated using (public.has_hub_role(array['admin']) or (public.has_hub_role(array['editor']) and created_by = auth.uid()));
commit;
