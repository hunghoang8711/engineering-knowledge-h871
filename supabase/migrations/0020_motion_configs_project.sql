-- Motion Simulator setups belong to a project and can be saved again.
-- Additive only: new columns, an index, a trigger and an update policy on motion_configs.
-- Requires 0001 (projects, has_hub_role) and 0019 (motion_configs). Safe to run again.
begin;
alter table public.motion_configs
  add column if not exists project_id uuid references public.projects(id) on delete cascade,
  add column if not exists updated_at timestamptz not null default now();
create index if not exists motion_configs_project_idx on public.motion_configs(project_id, updated_at desc);

create or replace function public.set_motion_config_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists motion_configs_updated_at on public.motion_configs;
create trigger motion_configs_updated_at
  before update on public.motion_configs
  for each row execute function public.set_motion_config_updated_at();

grant update on public.motion_configs to authenticated;
drop policy if exists "editors update motion configs" on public.motion_configs;
create policy "editors update motion configs" on public.motion_configs
  for update to authenticated
  using (public.has_hub_role(array['admin','editor']))
  with check (public.has_hub_role(array['admin','editor']));
commit;
