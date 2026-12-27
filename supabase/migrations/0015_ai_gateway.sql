-- 0015_ai_gateway.sql
-- Shared AI job queue for every AI feature of the H871 site.
-- Additive: the 0007-0009 queue and its functions are left untouched for rollback.
-- Requires 0004 (project_ai_analyses) and 0007.

begin;

create table if not exists public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  task text not null,
  project_id uuid references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  analysis_id uuid references public.project_ai_analyses(id) on delete cascade,
  depth text not null default 'standard' check (depth in ('standard','deep')),
  use_cache boolean not null default false,
  prompt_version text not null,
  input_sha256 text,
  idempotency_key text not null,
  status text not null default 'queued'
    check (status in ('queued','processing','succeeded','failed','quota_exhausted','cancelled')),
  mode text not null default 'direct' check (mode in ('direct','background')),
  interaction_id text,
  model text,
  attempt_count integer not null default 0,
  max_attempts integer not null default 3 check (max_attempts between 1 and 5),
  available_at timestamptz not null default now(),
  lease_token uuid,
  lease_expires_at timestamptz,
  result jsonb,
  error_code text,
  error_message text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (created_by, idempotency_key)
);

create index if not exists ai_jobs_claim_idx on public.ai_jobs(status, available_at);
create index if not exists ai_jobs_cache_idx
  on public.ai_jobs(project_id, task, input_sha256) where status = 'succeeded';

-- One row per provider call: used to compare speed, errors and token use.
create table if not exists public.ai_usage_events (
  id bigint generated always as identity primary key,
  job_id uuid references public.ai_jobs(id) on delete cascade,
  model text not null,
  mode text not null,
  http_status integer,
  outcome text not null,
  latency_ms integer,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

alter table public.ai_jobs enable row level security;
alter table public.ai_usage_events enable row level security;
revoke all on table public.ai_jobs, public.ai_usage_events from anon, authenticated;
grant all on table public.ai_jobs, public.ai_usage_events to service_role;

create or replace function public.ai_enqueue_job(
  p_task text, p_project_id uuid, p_document_id uuid, p_user_id uuid,
  p_idempotency_key text, p_depth text, p_use_cache boolean,
  p_prompt_version text, p_model text, p_mode text
)
returns table (job_id uuid, analysis_id uuid, job_status text, was_created boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.ai_jobs%rowtype;
  v_analysis_id uuid;
begin
  if (auth.jwt() ->> 'role') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if not exists (select 1 from public.documents d
                 where d.id = p_document_id and d.project_id = p_project_id) then
    raise exception 'DOCUMENT_NOT_FOUND_FOR_PROJECT';
  end if;

  -- Serialise per document so double clicks cannot create two active jobs.
  perform pg_advisory_xact_lock(hashtextextended(p_document_id::text || p_task, 0));

  select j.* into v_job from public.ai_jobs j
  where j.document_id = p_document_id and j.project_id = p_project_id
    and j.task = p_task
    and ((j.created_by = p_user_id and j.idempotency_key = p_idempotency_key)
      or (j.depth = p_depth and j.status in ('queued','processing')))
  order by j.created_at desc limit 1;
  if found then
    return query select v_job.id, v_job.analysis_id, v_job.status, false;
    return;
  end if;

  insert into public.project_ai_analyses (project_id, document_id, provider, model, status, requested_by)
  values (p_project_id, p_document_id, 'gemini', p_model, 'queued', p_user_id)
  returning id into v_analysis_id;

  insert into public.ai_jobs (task, project_id, document_id, analysis_id, depth, use_cache,
    prompt_version, idempotency_key, mode, model, created_by)
  values (p_task, p_project_id, p_document_id, v_analysis_id, p_depth, p_use_cache,
    p_prompt_version, p_idempotency_key, p_mode, p_model, p_user_id)
  returning * into v_job;

  return query select v_job.id, v_analysis_id, v_job.status, true;
end;
$$;

-- Claim one due job (optionally a specific one). Submissions consume attempts;
-- polling an existing background interaction does not.
create or replace function public.ai_claim_job(
  p_job_id uuid default null, p_lease_seconds integer default 150
)
returns setof public.ai_jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.ai_jobs%rowtype;
begin
  if (auth.jwt() ->> 'role') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  with dead as (
    update public.ai_jobs j
    set status = 'failed', lease_token = null, lease_expires_at = null,
        error_code = 'WORKER_STOPPED_MAX_ATTEMPTS',
        error_message = 'The worker stopped before finishing and no attempts remain.',
        completed_at = now(), updated_at = now()
    where j.status = 'processing' and j.lease_expires_at < now()
      and j.interaction_id is null and j.attempt_count >= j.max_attempts
    returning j.analysis_id, j.error_code, j.error_message
  )
  update public.project_ai_analyses a
  set status = 'failed', error_code = dead.error_code,
      error_message = dead.error_message, completed_at = now()
  from dead where a.id = dead.analysis_id;

  select j.* into v_job from public.ai_jobs j
  where (p_job_id is null or j.id = p_job_id)
    and ((j.status = 'queued' and j.available_at <= now())
      or (j.status = 'processing' and j.lease_expires_at < now()))
    and (j.interaction_id is not null or j.attempt_count < j.max_attempts)
  order by j.available_at, j.created_at
  for update skip locked
  limit 1;
  if not found then return; end if;

  update public.ai_jobs j
  set status = 'processing',
      -- A direct call that outlived the worker is retried in background mode.
      mode = case when j.status = 'processing' then 'background' else j.mode end,
      attempt_count = j.attempt_count + case when j.interaction_id is null then 1 else 0 end,
      lease_token = gen_random_uuid(),
      lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  where j.id = v_job.id
  returning j.* into v_job;

  update public.project_ai_analyses
  set status = 'processing', started_at = coalesce(started_at, now()),
      completed_at = null, error_code = null, error_message = null
  where id = v_job.analysis_id;

  return next v_job;
end;
$$;

-- Give the job back to the queue (retry later, or keep polling an interaction).
create or replace function public.ai_release_job(
  p_job_id uuid, p_lease_token uuid, p_delay_seconds integer,
  p_mode text, p_interaction_id text, p_error_code text
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_analysis_id uuid;
begin
  if (auth.jwt() ->> 'role') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  update public.ai_jobs
  set status = 'queued', mode = p_mode, interaction_id = p_interaction_id,
      error_code = p_error_code,
      available_at = now() + make_interval(secs => greatest(0, least(p_delay_seconds, 3600))),
      lease_token = null, lease_expires_at = null, updated_at = now()
  where id = p_job_id and status = 'processing' and lease_token = p_lease_token
  returning analysis_id into v_analysis_id;
  if not found then return false; end if;
  update public.project_ai_analyses set status = 'queued', error_code = p_error_code
  where id = v_analysis_id;
  return true;
end;
$$;

create or replace function public.ai_finish_job(
  p_job_id uuid, p_lease_token uuid, p_status text, p_result jsonb,
  p_model text, p_input_sha256 text, p_error_code text, p_error_message text
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.ai_jobs%rowtype;
begin
  if (auth.jwt() ->> 'role') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_status not in ('succeeded','failed','quota_exhausted') then
    raise exception 'INVALID_FINAL_STATUS';
  end if;
  if p_status = 'succeeded' and nullif(btrim(p_result->>'summary'), '') is null then
    raise exception 'INVALID_ANALYSIS_RESULT';
  end if;

  update public.ai_jobs
  set status = p_status, result = p_result, model = coalesce(p_model, model),
      input_sha256 = coalesce(p_input_sha256, input_sha256),
      error_code = left(p_error_code, 120), error_message = left(p_error_message, 2000),
      lease_token = null, lease_expires_at = null,
      completed_at = now(), updated_at = now()
  where id = p_job_id and status = 'processing' and lease_token = p_lease_token
  returning * into v_job;
  if not found then return false; end if;

  if p_status = 'succeeded' then
    update public.project_ai_analyses
    set status = 'succeeded', result = p_result, model = coalesce(p_model, model),
        document_sha256 = p_input_sha256,
        summary = p_result->>'summary',
        technical_scope = p_result->>'technical_scope',
        key_equipment = coalesce(p_result->'key_equipment', '[]'::jsonb),
        requirements = coalesce(p_result->'requirements', '[]'::jsonb),
        risks = coalesce(p_result->'risks', '[]'::jsonb),
        open_questions = coalesce(p_result->'open_questions', '[]'::jsonb),
        suggested_tags = array(select jsonb_array_elements_text(coalesce(p_result->'suggested_tags','[]'::jsonb))),
        source_references = coalesce(p_result->'source_references', '[]'::jsonb),
        error_code = null, error_message = null, completed_at = now()
    where id = v_job.analysis_id;
  else
    update public.project_ai_analyses
    set status = p_status, error_code = left(p_error_code, 120),
        error_message = left(p_error_message, 2000), completed_at = now()
    where id = v_job.analysis_id;
  end if;
  return true;
end;
$$;

revoke all on function public.ai_enqueue_job(text,uuid,uuid,uuid,text,text,boolean,text,text,text) from public, anon, authenticated;
revoke all on function public.ai_claim_job(uuid,integer) from public, anon, authenticated;
revoke all on function public.ai_release_job(uuid,uuid,integer,text,text,text) from public, anon, authenticated;
revoke all on function public.ai_finish_job(uuid,uuid,text,jsonb,text,text,text,text) from public, anon, authenticated;
grant execute on function public.ai_enqueue_job(text,uuid,uuid,uuid,text,text,boolean,text,text,text) to service_role;
grant execute on function public.ai_claim_job(uuid,integer) to service_role;
grant execute on function public.ai_release_job(uuid,uuid,integer,text,text,text) to service_role;
grant execute on function public.ai_finish_job(uuid,uuid,text,jsonb,text,text,text,text) to service_role;

-- Push status changes to the browser. RLS still decides who receives rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public'
                       and tablename = 'project_ai_analyses') then
    alter publication supabase_realtime add table public.project_ai_analyses;
  end if;
end $$;

commit;
