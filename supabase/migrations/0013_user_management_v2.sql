-- H871 User Management V2: account lifecycle and privileged-action audit.
-- Apply once in the dedicated H871 Supabase project SQL Editor.
create table if not exists public.hub_user_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','disabled')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.hub_user_accounts (user_id, status)
select user_id, 'active' from public.hub_usernames
on conflict (user_id) do nothing;

create table if not exists public.hub_user_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('user_created','role_changed','account_disabled','account_enabled','password_reset')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists hub_user_audit_target_created_idx
  on public.hub_user_audit_log(target_user_id, created_at desc);
create index if not exists hub_user_audit_actor_created_idx
  on public.hub_user_audit_log(actor_user_id, created_at desc);

alter table public.hub_user_accounts enable row level security;
alter table public.hub_user_audit_log enable row level security;
revoke all on table public.hub_user_accounts from anon, authenticated;
revoke all on table public.hub_user_audit_log from anon, authenticated;

-- Disabled accounts lose all role-derived RLS access immediately, including
-- already-issued JWT sessions. Accounts without a lifecycle row remain active
-- for backward compatibility with the original email-based administrator.
create or replace function public.has_hub_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles r
    where r.user_id = auth.uid()
      and r.role = any(allowed_roles)
      and not exists (
        select 1 from public.hub_user_accounts a
        where a.user_id = r.user_id and a.status = 'disabled'
      )
  );
$$;
revoke all on function public.has_hub_role(text[]) from public;
grant execute on function public.has_hub_role(text[]) to authenticated;
