-- H871 username authentication mapping.
-- Passwords remain exclusively in Supabase Auth; this table stores no credentials.
create table if not exists public.hub_usernames (
  username text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint hub_usernames_format check (username ~ '^[a-z0-9._-]{3,32}$')
);
alter table public.hub_usernames enable row level security;
-- No client policies and no grants: only trusted Edge Functions using service_role
-- may read/write username mappings. Never expose username-to-auth-email lookup.
revoke all on table public.hub_usernames from anon, authenticated;
