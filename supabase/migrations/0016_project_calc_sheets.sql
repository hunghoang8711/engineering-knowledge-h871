-- Saved engineering calculation sheets, many per project.
-- Additive only: creates one new table and does not change existing tables or policies.
-- Requires 0001 (projects, has_hub_role). Safe to run again. Applied to the live project on 2026-12-27.
create table if not exists public.project_calc_sheets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('ballscrew', 'conveyor', 'beltdrive', 'pneumatic', 'mechanism')),
  tool text not null default '',
  title text not null check (char_length(title) between 1 and 160),
  data jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_calc_sheets_project_id_idx
  on public.project_calc_sheets(project_id, updated_at desc);

alter table public.project_calc_sheets enable row level security;
revoke all on public.project_calc_sheets from anon;
grant select, insert, update, delete on public.project_calc_sheets to authenticated;

drop policy if exists "active members read project calc sheets" on public.project_calc_sheets;
create policy "active members read project calc sheets"
  on public.project_calc_sheets for select to authenticated
  using (public.has_hub_role(array['admin','editor','viewer']));

drop policy if exists "editors manage project calc sheets" on public.project_calc_sheets;
create policy "editors manage project calc sheets"
  on public.project_calc_sheets for all to authenticated
  using (public.has_hub_role(array['admin','editor']))
  with check (public.has_hub_role(array['admin','editor']));

create or replace function public.set_project_calc_sheet_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists project_calc_sheets_updated_at on public.project_calc_sheets;
create trigger project_calc_sheets_updated_at
  before update on public.project_calc_sheets
  for each row execute function public.set_project_calc_sheet_updated_at();
